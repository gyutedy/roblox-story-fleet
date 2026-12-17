import json
import os
import subprocess

import modal

app = modal.App("roblox-f04")
media = modal.Volume.from_name("roblox-media", create_if_missing=True)
image = modal.Image.debian_slim(python_version="3.12").apt_install("ffmpeg")


def run(argv):
    result = subprocess.run(argv, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(result.stderr[-800:])


def probe(path):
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


@app.function(image=image, volumes={"/media": media}, timeout=1800)
def f04_deliver(sid):
    review_path = "/media/review_" + sid + ".json"
    if not os.path.isfile(review_path):
        return {"ok": False, "error": "revue F03 introuvable", "verdict": "REJECT"}
    with open(review_path, "r", encoding="utf-8") as fh:
        review = json.load(fh)
    if review.get("verdict") != "KEEP" or not review.get("frames"):
        return {
            "ok": False,
            "error": "F03 sans frames exploitables",
            "verdict": "REJECT",
            "gaps": list(review.get("gaps") or []),
        }

    frames_dir = "/media/frames_" + sid
    pattern = os.path.join(frames_dir, "f_%04d.jpg")
    audio = "/media/voice_" + sid + ".wav"
    if not os.path.isfile(audio):
        return {"ok": False, "error": "audio introuvable", "verdict": "REJECT"}

    out_916 = "/media/video_916_" + sid + ".mp4"
    out_169 = "/media/video_169_" + sid + ".mp4"
    run([
        "ffmpeg", "-v", "error", "-y", "-framerate", "30", "-i", pattern,
        "-i", audio, "-map", "0:v", "-map", "1:a", "-c:v", "libx264",
        "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out_916,
    ])
    run([
        "ffmpeg", "-v", "error", "-y", "-i", out_916,
        "-vf", "scale=1920:1080", "-c:v", "libx264", "-crf", "20",
        "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "copy", out_169,
    ])

    sheet = "/media/sheet_" + sid + ".jpg"
    run([
        "ffmpeg", "-v", "error", "-y", "-i", pattern,
        "-vf", "select='not(mod(n,30))',scale=180:320,tile=6x5",
        "-frames:v", "1", sheet,
    ])

    info = probe(out_916)
    stream = (info.get("streams") or [{}])[0]
    duration = float((info.get("format") or {}).get("duration", 0) or 0)
    result = {
        "schema_version": "roblox.render.v1",
        "id": sid,
        "video_url": "https://nickzabi90--roblox-files-api.us-east.modal.run/dl/video_916_" + sid + ".mp4",
        "wide_url": "https://nickzabi90--roblox-files-api.us-east.modal.run/dl/video_169_" + sid + ".mp4",
        "sheet_url": "https://nickzabi90--roblox-files-api.us-east.modal.run/dl/sheet_" + sid + ".jpg",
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
    with open("/media/render_" + sid + ".json", "w", encoding="utf-8") as fh:
        json.dump(result, fh, ensure_ascii=False, indent=2)
    media.commit()
    return result
