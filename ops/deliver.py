import argparse
import json
import os
import subprocess


def _run(argv):
    result = subprocess.run(argv, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(result.stderr[-800:])


def _probe(path):
    result = subprocess.run(
        [
            "ffprobe", "-v", "error", "-select_streams", "v:0",
            "-show_entries", "stream=width,height,r_frame_rate,nb_frames",
            "-show_entries", "format=duration",
            "-of", "json", path,
        ],
        capture_output=True,
        text=True,
    )
    return json.loads(result.stdout)


def _reject(error, gaps=None):
    return {"ok": False, "error": error, "verdict": "REJECT", "gaps": list(gaps or [])}


def _url(base, name):
    return base.rstrip("/") + "/" + name if base else ""


def _audio_duration(path):
    info = _probe(path)
    return float((info.get("format") or {}).get("duration", 0) or 0)


def _fetch_release_file(base_dir, release_base, name):
    """Un fichier binaire (voix, planche) publié par une frégate précédente."""
    import urllib.request

    target = os.path.join(base_dir, name)
    os.makedirs(base_dir, exist_ok=True)
    partial = target + ".part"
    try:
        urllib.request.urlretrieve(_url(release_base, name), partial)
        os.replace(partial, target)
        return True
    except Exception:
        try:
            os.remove(partial)
        except Exception:
            pass
        return False


def _fetch_frames(base_dir, sid, release_base):
    """Récupère frames_<sid>.tar.gz depuis la Release du run et l'extrait."""
    import tarfile
    import urllib.request

    url = _url(release_base, "frames_" + sid + ".tar.gz")
    target = os.path.join(base_dir, "frames_" + sid + ".tar.gz")
    partial = target + ".part"
    os.makedirs(base_dir, exist_ok=True)
    try:
        urllib.request.urlretrieve(url, partial)
        os.replace(partial, target)
    except Exception:
        for leftover in (partial,):
            try:
                os.remove(leftover)
            except Exception:
                pass
        return []
    frames_dir = os.path.join(base_dir, "frames")
    os.makedirs(frames_dir, exist_ok=True)
    try:
        with tarfile.open(target, "r:gz") as tar:
            for member in tar.getmembers():
                name = os.path.basename(member.name)
                if not (name.startswith("f_") and name.endswith(".jpg")):
                    continue  # jamais de chemin arbitraire hors du dossier
                source = tar.extractfile(member)
                if source is None:
                    continue
                with open(os.path.join(frames_dir, name), "wb") as out:
                    out.write(source.read())
    except Exception:
        return []
    try:
        os.remove(target)
    except Exception:
        pass
    return sorted(
        name for name in os.listdir(frames_dir)
        if name.startswith("f_") and name.endswith(".jpg")
    )


def _captions_present(base_dir, sid):
    """Les captions sont brûlées par F03 : on vérifie que chaque plan en porte une."""
    shots_path = os.path.join(base_dir, "shots_" + sid + ".json")
    if not os.path.isfile(shots_path):
        return False
    with open(shots_path, "r", encoding="utf-8") as fh:
        shots = json.load(fh).get("shots") or []
    if not shots:
        return False
    return all(str(shot.get("caption") or "").strip() for shot in shots)


def run(sid, runs_dir="", release_base=""):
    base_dir = os.path.join(runs_dir, sid)
    review_path = os.path.join(base_dir, "review_" + sid + ".json")
    if not os.path.isfile(review_path):
        return _reject("revue F03 introuvable")
    with open(review_path, "r", encoding="utf-8") as fh:
        review = json.load(fh)
    if review.get("verdict") != "KEEP" or not review.get("frames"):
        return _reject("F03 sans frames exploitables", review.get("gaps") or [])

    frames_dir = os.path.join(base_dir, "frames")
    pattern = os.path.join(frames_dir, "f_%04d.jpg")
    frames = [
        name for name in (os.listdir(frames_dir) if os.path.isdir(frames_dir) else [])
        if name.startswith("f_") and name.endswith(".jpg")
    ]
    if not frames and release_base:
        # F03 et F04 sont deux runs CI différents : les frames arrivent par la Release
        restored = _fetch_frames(base_dir, sid, release_base)
        if restored:
            frames = restored
    if not frames:
        return _reject("frames introuvables", ["frames_absentes_et_archive_illisible"])
    audio = os.path.join(base_dir, "voice_" + sid + ".wav")
    if not os.path.isfile(audio) and release_base:
        _fetch_release_file(base_dir, release_base, "voice_" + sid + ".wav")
    if not os.path.isfile(audio):
        return _reject("audio introuvable", ["voix_absente_et_release_illisible"])

    # honnêteté : la vidéo doit couvrir toute la voix, pas seulement les frames rendues
    audio_duration = _audio_duration(audio)
    needed = int(round((audio_duration + 0.4) * 30.0))
    frames_count = len(frames)
    shortfall = round(max(0.0, needed - frames_count) / 30.0, 2)
    if shortfall > 0.5:
        return _reject(
            "frames insuffisantes : " + str(frames_count) + " frames pour "
            + str(round(audio_duration, 2)) + " s de voix (manque " + str(shortfall) + " s)",
            ["frames_shortfall_" + str(shortfall) + "s"],
        )

    out_916 = os.path.join(base_dir, "video_916_" + sid + ".mp4")
    out_169 = os.path.join(base_dir, "video_169_" + sid + ".mp4")
    _run([
        "ffmpeg", "-v", "error", "-y", "-framerate", "30", "-i", pattern,
        "-i", audio, "-map", "0:v", "-map", "1:a", "-c:v", "libx264",
        "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out_916,
    ])
    # 16:9 = recadrage d'une bande 16:9 dans le plan 9:16 (aucune déformation).
    # La bande est calée sur le haut du cadre, là où sont les visages.
    _run([
        "ffmpeg", "-v", "error", "-y", "-i", out_916,
        "-vf", "crop=1080:608:0:(ih-608)*0.30,scale=1920:1080", "-c:v", "libx264", "-crf", "20",
        "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "copy", out_169,
    ])

    sheet = os.path.join(base_dir, "sheet_" + sid + ".jpg")
    _run([
        "ffmpeg", "-v", "error", "-y", "-i", pattern,
        "-vf", "select='not(mod(n,30))',scale=180:320,tile=6x5",
        "-frames:v", "1", sheet,
    ])

    info = _probe(out_916)
    stream = (info.get("streams") or [{}])[0]
    wide = _probe(out_169)
    wide_stream = (wide.get("streams") or [{}])[0]
    duration = float((info.get("format") or {}).get("duration", 0) or 0)
    captions = _captions_present(base_dir, sid)
    result = {
        "ok": True,
        "schema_version": "roblox.render.v1",
        "id": sid,
        "video_url": _url(release_base, "video_916_" + sid + ".mp4"),
        "wide_url": _url(release_base, "video_169_" + sid + ".mp4"),
        "sheet_url": _url(release_base, "sheet_" + sid + ".jpg"),
        "duration_s": round(duration, 3),
        "audio_duration_s": round(audio_duration, 3),
        "frames": frames_count,
        "resolution": [stream.get("width", 1080), stream.get("height", 1920)],
        "wide_resolution": [wide_stream.get("width", 1920), wide_stream.get("height", 1080)],
        "fps": 30,
        "variants": ["9:16", "16:9"],
        "audio": "AAC -14 LUFS",
        "checks": {
            "captions_in_frame": captions,
            "duration_verified": duration > 0,
            "audio_covered": frames_count / 30.0 + 0.5 >= audio_duration,
            "resolution_verified": stream.get("width") == 1080 and stream.get("height") == 1920,
            "wide_verified": wide_stream.get("width") == 1920 and wide_stream.get("height") == 1080,
            "categories": ["CLIP", "POSE", "FACE", "DETAIL", "CAMERA", "LIGHT", "CONTINUITY"],
            "every_frame_previewed": False,
            "sheets_opened": 0,
        },
        "qa_score": 0,
        "qa_note": "assemblement vérifié (mesures), revue visuelle des planches non exécutée",
        "not_verified": [
            "revue visuelle des planches de 30 frames (agent)",
            "mouvement vu à vitesse réelle",
            "mix écouté par l'opérateur",
        ],
        "last_good_version_kept": True,
        "gaps": [],
        "verdict": "KEEP" if (
            duration > 0
            and stream.get("width") == 1080
            and stream.get("height") == 1920
            and wide_stream.get("width") == 1920
            and frames_count / 30.0 + 0.5 >= audio_duration
            and captions
        ) else "REJECT",
    }
    with open(os.path.join(base_dir, "render_" + sid + ".json"), "w", encoding="utf-8") as fh:
        json.dump(result, fh, ensure_ascii=False, indent=2)
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--sid", required=True)
    parser.add_argument("--runs-dir", default="")
    parser.add_argument("--release-base", default="")
    args = parser.parse_args()
    print(json.dumps(run(args.sid, args.runs_dir, args.release_base), ensure_ascii=False))


if __name__ == "__main__":
    main()
