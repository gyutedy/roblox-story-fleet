import argparse
import base64
import json
import math
import os
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright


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


def run(sid, limit=0, runs_dir="", codebase_dir="") -> dict:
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

    sets_path = os.path.join(codebase_dir, "sets.json")
    if os.path.isfile(sets_path):
        with open(sets_path, "r", encoding="utf-8") as fh:
            inventory = fh.read()
        with open(os.path.join(web_dir, "sets.json"), "w", encoding="utf-8") as fh:
            fh.write(inventory)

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
    args = parser.parse_args()
    print(json.dumps(run(args.sid, args.limit, args.runs_dir, args.codebase_dir), ensure_ascii=False))


if __name__ == "__main__":
    main()
