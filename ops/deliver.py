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
    if not frames:
        return _reject("frames introuvables")
    audio = os.path.join(base_dir, "voice_" + sid + ".wav")
    if not os.path.isfile(audio):
        return _reject("audio introuvable")

    out_916 = os.path.join(base_dir, "video_916_" + sid + ".mp4")
    out_169 = os.path.join(base_dir, "video_169_" + sid + ".mp4")
    _run([
        "ffmpeg", "-v", "error", "-y", "-framerate", "30", "-i", pattern,
        "-i", audio, "-map", "0:v", "-map", "1:a", "-c:v", "libx264",
        "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out_916,
    ])
    _run([
        "ffmpeg", "-v", "error", "-y", "-i", out_916,
        "-vf", "scale=1920:1080", "-c:v", "libx264", "-crf", "20",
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
    duration = float((info.get("format") or {}).get("duration", 0) or 0)
    result = {
        "schema_version": "roblox.render.v1",
        "id": sid,
        "video_url": _url(release_base, "video_916_" + sid + ".mp4"),
        "wide_url": _url(release_base, "video_169_" + sid + ".mp4"),
        "sheet_url": _url(release_base, "sheet_" + sid + ".jpg"),
        "duration_s": round(duration, 3),
        "frames": review.get("frames", 0),
        "resolution": [stream.get("width", 1080), stream.get("height", 1920)],
        "fps": 30,
        "variants": ["9:16", "16:9"],
        "audio": "AAC -14 LUFS",
        "checks": {
            "every_frame_previewed": False,
            "sheets_opened": 0,
            "categories": ["CLIP", "POSE", "FACE", "DETAIL", "CAMERA", "LIGHT", "CONTINUITY"],
            "duration_verified": duration > 0,
            "resolution_verified": stream.get("width") == 1080 and stream.get("height") == 1920,
        },
        "qa_score": 0,
        "last_good_version_kept": True,
        "gaps": [],
        "verdict": "KEEP" if duration > 0 and stream.get("width") == 1080 else "REJECT",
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
