import argparse
import base64
import hashlib
import json
import math
import os
import subprocess
import sys
import time


def _report(sid, frames, expected, fps, errors):
    return {
        "ok": True,
        "schema_version": "roblox.render.v1",
        "id": sid,
        "frames": frames,
        "expected_frames": expected,
        "resolution": [1080, 1920],
        "engine": "roblox_kit_v8",
        "fps": fps,
        "verdict": "KEEP" if frames == expected and not errors else "REJECT",
        "gaps": errors[:20],
    }


def _probe_indexes(shots, spec):
    """Choisit les plans à sonder. spec = "10" (aléatoire) ou "3,7,12" (explicite)."""
    import random
    total = len(shots)
    if not total:
        return []
    if "," in str(spec):
        wanted = [int(x) for x in str(spec).split(",") if str(x).strip().isdigit()]
        return [i for i in wanted if 0 <= i < total]
    count = max(1, int(float(spec or 10)))
    seed = int(hashlib.sha1((shots[0].get("caption", "") + str(total)).encode("utf-8")).hexdigest()[:8], 16)
    return sorted(random.Random(seed).sample(range(total), min(count, total)))


def _uniformity(path):
    """Écart-type d'une vignette en niveaux de gris : une frame quasi unie = caméra dans un objet."""
    from PIL import Image
    import numpy as np
    with Image.open(path) as image:
        small = image.convert("L").resize((64, 114))
        return float(np.asarray(small, dtype="float32").std())


def _probe_sheet(entries, out_path, cols=5, cell=(216, 384)):
    """Planche numérotée des frames sondées."""
    from PIL import Image, ImageDraw
    rows = (len(entries) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell[0], rows * (cell[1] + 22)), (12, 12, 16))
    draw = ImageDraw.Draw(sheet)
    for i, entry in enumerate(entries):
        with Image.open(entry["path"]) as image:
            thumb = image.convert("RGB").resize(cell)
        x = (i % cols) * cell[0]
        y = (i // cols) * (cell[1] + 22)
        sheet.paste(thumb, (x, y))
        draw.text((x + 4, y + cell[1] + 4),
                  "%d. %s  %s%s%s" % (entry["id"], str(entry.get("caption") or "")[:20], entry["verdict"],
                                      "  CAM!" if entry["camBlocked"] else "",
                                      "" if entry.get("feetGap") is None else "  pieds %+.2f" % entry["feetGap"]),
                  fill=(255, 220, 90) if entry["verdict"] == "OK" else (255, 90, 90))
    sheet.save(out_path, "JPEG", quality=88)
    return out_path


def staged_shots(codebase_dir, mode="indoor", fps=30):
    """Plans de contrôle posés sur les ancres du décor (intérieurs ou extérieurs)."""
    with open(os.path.join(codebase_dir, "sets.json"), "r", encoding="utf-8") as fh:
        anchors = (json.load(fh) or {}).get("anchors") or {}
    if mode == "outdoor":
        plan = [
            ("devant la maison", "street", anchors.get("house_front"), "stand"),
            ("dans un espace vert", "green", anchors.get("green"), "stand"),
        ]
    elif mode == "maison":
        # Les 4 plans demandés : l'homme chez lui, la télévision, quatre acteurs
        # (un souriant + trois en colère), un acteur assis à table.
        plan = [
            ("l'homme dans la maison", "living", anchors.get("living"), "stand",
             {"forceRel": {"loc": [0.0, 1.75, 0.60], "look": [0.0, 0.0, 0.50]}, "lens": 15},
             {"expression": "smile"}),
            ("devant la télévision", "tv", anchors.get("living"), "stand",
             {"forceRel": {"loc": [0.0, 1.75, 0.72], "look": [0.0, -0.10, 0.72]}, "lens": 20},
             {"expression": "smile"}),
            ("quatre acteurs", "living", anchors.get("living"), "stand",
             {"forceRel": {"loc": [0.0, 1.88, 0.78], "look": [0.0, 0.0, 0.52]}, "lens": 10},
             {"expression": "smile"}),
            ("assis à table", "dining", anchors.get("living"), "sit",
             {"forceRel": {"loc": [0.40, -1.80, 0.48], "look": [0.0, 0.10, 0.55]}, "lens": 20},
             {"expression": "smile"}),
        ]
    else:
        plan = [
            ("devant la maison", "outdoor", anchors.get("outdoor"), "stand"),
            ("dans la chambre", "bedroom", anchors.get("bedroom"), "stand"),
            ("dans le salon", "living", anchors.get("living"), "stand"),
            ("au lit il dort", "bed", anchors.get("bed"), "lie"),
        ]
    shots = []
    for index, entree in enumerate(plan):
        label, stage, anchor, pose = entree[0], entree[1], entree[2], entree[3]
        cam = entree[4] if len(entree) > 4 else {"lens": 35, "move": "none"}
        face = entree[5] if len(entree) > 5 else {"expression": "sleepy" if pose == "lie" else "neutral"}
        if not anchor:
            continue
        shots.append({
            "id": index + 1, "t0": float(index), "t1": float(index) + 1.0,
            "set": "brookhaven", "camera": cam,
            "cast": (["narrator", "gus", "grandma", "lantern_men"]
                     if label.startswith("quatre") else ["narrator"]),
            "faces": ({"narrator": "smile", "gus": "angry", "grandma": "angry", "lantern_men": "angry"}
                      if label.startswith("quatre") else {"narrator": face.get("expression", "neutral")}),
            "face": {**face, "talk": False, "blink": True, "look": [0, 0]},
            "props": [], "sfx": [],
            "scene": {"object": "none", "pose": pose, "action": "establish" if stage == "outdoor" else "idle"},
            "stage": stage, "anchor": anchor.get("pos"), "facing": anchor.get("facing"),
            "caption": label, "w0": 0, "w1": 0,
        })
    return {"schema_version": "roblox.shots.v1", "size": [1080, 1920], "fps": fps,
            "duration_s": float(len(shots)), "shots": shots, "staged": True}


def run_probe(sid, frames, runs_dir="", codebase_dir="", shots_doc=None) -> dict:
    """Rend quelques frames choisies pour juger décor + proportions + cadrage, sans vidéo."""
    from playwright.sync_api import sync_playwright

    if shots_doc is not None:
        shots = shots_doc
        os.makedirs(os.path.join(runs_dir, sid), exist_ok=True)
        # JAMAIS "shots_<sid>.json" : c'est le plan du film, écrit par F02. La sonde avait
        # écrasé la timeline et le rendu complet ne rendait plus que les 4 plans de contrôle.
        with open(os.path.join(runs_dir, sid, "probe_shots_" + sid + ".json"), "w", encoding="utf-8") as fh:
            json.dump(shots, fh, ensure_ascii=False, indent=2)
    else:
        shots_path = os.path.join(runs_dir, sid, "shots_" + sid + ".json")
        if not os.path.isfile(shots_path):
            return {"ok": False, "error": "plan de plans introuvable", "verdict": "REJECT"}
        with open(shots_path, "r", encoding="utf-8") as fh:
            shots = json.load(fh)
    web_dir = os.path.join(codebase_dir, "web")
    with open(os.path.join(web_dir, "shots.json"), "w", encoding="utf-8") as fh:
        json.dump(shots, fh, ensure_ascii=False)
    voice_path = os.path.join(runs_dir, sid, "voice_" + sid + ".json")
    if os.path.isfile(voice_path):
        with open(voice_path, "r", encoding="utf-8") as fh:
            voice_doc = json.load(fh)
        with open(os.path.join(web_dir, "words.json"), "w", encoding="utf-8") as fh:
            json.dump({"words": voice_doc.get("words") or []}, fh, ensure_ascii=False)

    indexes = _probe_indexes(shots["shots"], frames)
    probe_dir = os.path.join(runs_dir, sid, "probe")
    os.makedirs(probe_dir, exist_ok=True)
    server = subprocess.Popen(
        [sys.executable, "-m", "http.server", "8099", "--bind", "127.0.0.1", "--directory", codebase_dir],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    time.sleep(1)
    entries, errors, scene_info = [], [], {}
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(args=[
                "--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
            ])
            page = browser.new_page(viewport={"width": 1080, "height": 1920})
            page.on("pageerror", lambda exc: errors.append("pageerror: " + str(exc)[:300]))
            page.on("requestfailed", lambda req: errors.append("requestfailed: " + str(req.url)[:160]))
            page.goto("http://127.0.0.1:8099/web/kit.html?sid=" + sid, timeout=180000)
            page.wait_for_function("document.title === 'DONE'", timeout=240000)
            scene_info = page.evaluate("() => window.sceneInfo()")
            for index in indexes:
                probe = page.evaluate("(i) => window.probeShot(i)", index)
                path = os.path.join(probe_dir, "probe_%02d.jpg" % index)
                import base64
                with open(path, "wb") as fh:
                    fh.write(base64.b64decode(probe["data"].split(",", 1)[1]))
                deviation = _uniformity(path)
                feet = probe.get("feet") or {}
                gap = feet.get("gap")
                planted = gap is not None and abs(gap) <= 0.10
                prop = probe.get("proportions") or {}
                # proportion : la distance de caméra doit rester dans la fenêtre nominale, sinon
                # l'acteur est minuscule ou collé ; et couché, la tête doit être sur l'oreiller.
                dist_ratio = None
                if prop.get("cameraNominal") and prop.get("cameraDistance"):
                    dist_ratio = round(prop["cameraDistance"] / prop["cameraNominal"], 3)
                framed = dist_ratio is None or 0.80 <= dist_ratio <= 2.0
                pillow_ok = prop.get("headOnPillow") is not False
                avertissements = []
                if not probe["headOnScreen"]:
                    avertissements.append("tete_hors_projection")
                if not framed:
                    avertissements.append("distance_camera")
                verdict = "OK" if (deviation >= 6 and not probe["camBlocked"]
                                  and planted and pillow_ok) else "REVOIR"
                entries.append({
                    "index": index, "id": probe["id"], "t": probe["t"],
                    "caption": probe["caption"], "scene": probe.get("scene"),
                    "cast": probe.get("cast"), "loc": probe["loc"], "look": probe["look"],
                    "lens": probe["lens"], "camBlocked": probe["camBlocked"],
                    "camFallback": probe["camFallback"], "headOnScreen": probe["headOnScreen"],
                    "deviation": round(deviation, 2), "feetGap": gap,
                    "feetZ": feet.get("feetZ"), "planted": planted,
                    "proportions": prop, "camDistRatio": dist_ratio, "warnings": avertissements,
                    "headOnPillow": prop.get("headOnPillow"), "pillowOk": pillow_ok,
                    "verdict": verdict, "path": path,
                })
    except Exception as exc:  # noqa: BLE001
        errors.append(str(exc)[:600])
    finally:
        server.terminate()
        try:
            server.wait(timeout=10)
        except subprocess.TimeoutExpired:
            server.kill()

    sheet = os.path.join(runs_dir, sid, "probe_" + sid + ".jpg")
    if entries:
        try:
            _probe_sheet(entries, sheet)
        except Exception as exc:  # noqa: BLE001
            errors.append("planche: " + str(exc)[:200])
    # ---- juge visuel : un modèle REGARDE la planche et constate (il ne place rien).
    # Il ne peut que refuser une frame ; son avis ne remplace jamais la mesure géométrique.
    jugement = {"ok": False, "model": "", "error": "planche absente", "cases": []}
    if entries and os.path.isfile(sheet):
        try:
            sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
            import judge as judge_mod
            # Une image par appel : la planche numérotée faisait halluciner le modèle
            # (« case inexistante ») et faisait refuser des frames correctes.
            avis_frame = []
            for entry in entries:
                pose = (entry.get("scene") or {}).get("pose")
                avis_frame.append(judge_mod.one(entry["path"], allonge=pose in ("lie", "sleep"),
                                                assis=pose == "sit"))
            jugement = {"ok": all(a.get("ok") for a in avis_frame),
                        "model": os.environ.get("GEMINI_MODEL", "") or "gemini-3.5-flash-lite",
                        "error": "" if all(a.get("ok") for a in avis_frame) else "refus du juge"}
            for entry, avis in zip(entries, avis_frame):
                avis["case"] = 1
        except Exception as exc:  # noqa: BLE001
            jugement = {"ok": False, "model": "", "error": "juge: " + str(exc)[:200], "cases": []}
        for entry, vu in zip(entries, avis_frame):
            entry["judge"] = {"ok": bool(vu.get("ok")), "reason": vu.get("reason", ""),
                              "facts": vu.get("facts", {})}
            if entry["verdict"] == "OK" and not entry["judge"]["ok"]:
                entry["verdict"] = "REVOIR"
                entry["judge_rejected"] = True

    review = [dict(entry, path=os.path.basename(entry["path"])) for entry in entries]
    report = {
        "ok": not errors,
        "id": sid,
        "mode": "probe",
        "requested": frames,
        "frames": len(entries),
        "scene": scene_info,
        "entries": review,
        "sheet": os.path.basename(sheet) if entries else "",
        "all_ok": bool(entries) and all(entry["verdict"] == "OK" for entry in entries),
        "judge": {"model": jugement.get("model", ""), "ok": bool(jugement.get("ok")),
                  "error": jugement.get("error", "")},
        "gaps": errors[:20],
        "verdict": "KEEP" if entries and not errors and all(e["verdict"] == "OK" for e in entries)
                   and jugement.get("ok") else "REJECT",
    }
    with open(os.path.join(runs_dir, sid, "probe_" + sid + ".json"), "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
    return report


def run(sid, limit=0, runs_dir="", codebase_dir="") -> dict:
    # L'import vivait seulement dans run_probe : le rendu complet plantait sur
    # « name 'sync_playwright' is not defined » et produisait 0 frame en annonçant success.
    from playwright.sync_api import sync_playwright
    errors = []
    written = 0
    fps = 30
    total = 0

    web_dir = os.path.join(codebase_dir, "web")
    frames_dir = os.path.join(runs_dir, sid, "frames")
    os.makedirs(web_dir, exist_ok=True)
    os.makedirs(frames_dir, exist_ok=True)

    shots_path = os.path.join(runs_dir, sid, "shots_" + sid + ".json")
    shots = None
    # garde-fou : on ne rend JAMAIS un plan de sonde comme s'il était le film
    try:
        with open(shots_path, "r", encoding="utf-8") as fh:
            _tete = json.load(fh)
        if _tete.get("staged"):
            return {"ok": False, "verdict": "REJECT", "frames": 0,
                    "gaps": ["le plan du film contient des plans de sonde (staged) : relancer F02"]}
    except (OSError, ValueError):
        pass
    if os.path.isfile(shots_path):
        with open(shots_path, "r", encoding="utf-8") as fh:
            raw = fh.read()
        shots = json.loads(raw)
        with open(os.path.join(web_dir, "shots.json"), "w", encoding="utf-8") as fh:
            fh.write(raw)
    else:
        errors.append("plan de plans introuvable")

    # mots réels pour les captions synchronisées (F03 les brûle dans le canvas)
    voice_path = os.path.join(runs_dir, sid, "voice_" + sid + ".json")
    if os.path.isfile(voice_path):
        with open(voice_path, "r", encoding="utf-8") as fh:
            voice_doc = json.load(fh)
        with open(os.path.join(web_dir, "words.json"), "w", encoding="utf-8") as fh:
            json.dump({"words": voice_doc.get("words") or []}, fh, ensure_ascii=False)
    else:
        errors.append("voice_" + sid + ".json introuvable : captions non synchronisées")


    if shots is not None:
        fps = shots.get("fps", 30)
        duration = shots.get("duration_s", 0)
        total = int(math.ceil(duration * fps))
        if limit and limit > 0:
            total = min(total, int(limit))

    server = None
    if shots is not None:
        server = subprocess.Popen(
            [sys.executable, "-m", "http.server", "8099", "--bind", "127.0.0.1", "--directory", codebase_dir],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        time.sleep(1)
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(
                    args=[
                        "--no-sandbox",
                        "--use-gl=angle",
                        "--use-angle=swiftshader",
                        "--enable-unsafe-swiftshader",
                        "--ignore-gpu-blocklist",
                    ]
                )
                page = browser.new_page(viewport={"width": 1080, "height": 1920})
                page.on("pageerror", lambda exc: errors.append("pageerror: " + str(exc)[:300]))
                page.on("console", lambda msg: errors.append("console." + msg.type + ": " + msg.text[:200])
                        if msg.type in ("error", "warning") else None)
                page.on("requestfailed", lambda req: errors.append(
                    "requestfailed: " + str(req.url)[:160] + " " + str(req.failure)[:80]))
                page.goto("http://127.0.0.1:8099/web/kit.html?sid=" + sid, timeout=120000)
                try:
                    page.wait_for_function("document.title === 'DONE'", timeout=180000)
                except Exception as exc:  # noqa: BLE001
                    detail = " | ".join(dict.fromkeys(errors))[:600]
                    raise RuntimeError("scène jamais prête (" + str(exc)[:120] + ") : " + detail)
                for frame in range(total):
                    data = page.evaluate("(f) => window.renderFrame(f)", frame)
                    if "," not in data:
                        errors.append("frame " + str(frame) + ": sortie vide")
                        continue
                    payload = base64.b64decode(data.split(",", 1)[1])
                    with open(os.path.join(frames_dir, "f_%04d.jpg" % frame), "wb") as fh:
                        fh.write(payload)
                    written += 1
        except Exception as exc:
            errors.append(str(exc)[:4000])
        finally:
            if server is not None:
                server.terminate()
                try:
                    server.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    server.kill()

    if written:
        try:
            subprocess.run(
                [
                    "ffmpeg", "-v", "error", "-y", "-i",
                    os.path.join(frames_dir, "f_%04d.jpg"),
                    "-vf", "select='not(mod(n,30))',scale=180:320,tile=6x5",
                    "-frames:v", "1",
                    os.path.join(runs_dir, sid, "storyboard_" + sid + ".jpg"),
                ],
                check=True,
                capture_output=True,
                text=True,
            )
        except Exception as exc:
            errors.append(str(exc)[:400])

    if written:
        archive = os.path.join(runs_dir, sid, "frames_" + sid + ".tar.gz")
        try:
            import tarfile
            with tarfile.open(archive, "w:gz") as tar:
                for name in sorted(os.listdir(frames_dir)):
                    if name.startswith("f_") and name.endswith(".jpg"):
                        tar.add(os.path.join(frames_dir, name), arcname=name)
        except Exception as exc:  # noqa: BLE001
            errors.append("archive des frames: " + str(exc)[:200])

    report = _report(sid, written, total, fps, errors)
    review_path = os.path.join(runs_dir, sid, "review_" + sid + ".json")
    with open(review_path, "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
    return report


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--sid", required=True)
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--runs-dir", default="")
    parser.add_argument("--codebase-dir", default="")
    parser.add_argument("--frames", default="", help="mode sonde : N plans au hasard, ou une liste 3,7,12")
    parser.add_argument("--anchors", action="store_true", help="mode ancres : devant la maison, chambre, salon, lit")
    parser.add_argument("--maison", action="store_true", help="mode maison : l'homme chez lui, la télé, quatre acteurs, assis à table")
    parser.add_argument("--outdoor", action="store_true", help="mode extérieur : devant la maison + espace vert")
    args = parser.parse_args()
    if args.outdoor:
        result = run_probe(args.sid, "2", args.runs_dir, args.codebase_dir,
                           shots_doc=staged_shots(args.codebase_dir, mode="outdoor"))
    elif args.maison:
        run_probe(args.sid, args.frames, runs_dir=args.runs_dir, codebase_dir=args.codebase_dir,
                  shots_doc=staged_shots(args.codebase_dir, mode="maison"))
    elif args.anchors:
        result = run_probe(args.sid, "4", args.runs_dir, args.codebase_dir,
                           shots_doc=staged_shots(args.codebase_dir))
    elif args.frames:
        result = run_probe(args.sid, args.frames, args.runs_dir, args.codebase_dir)
    else:
        result = run(args.sid, args.limit, args.runs_dir, args.codebase_dir)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
