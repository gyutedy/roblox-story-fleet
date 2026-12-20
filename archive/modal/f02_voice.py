import json
import os
import re
import subprocess
import time
import urllib.error
import urllib.request
import wave

import modal

app = modal.App("roblox-f02")
secret = modal.Secret.from_name("roblox-llm")
stories = modal.Volume.from_name("roblox-stories", create_if_missing=True)
media = modal.Volume.from_name("roblox-media", create_if_missing=True)

image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("ffmpeg")
    .pip_install("faster-whisper", "av==18.1.1")
)

PITCH = 1.35
SPEED = 1.25
ATEMPO = SPEED / PITCH
SR = 24000


def scene_for(caption):
    text = str(caption or "").lower()
    if any(k in text for k in ("12", "midnight", "bell", "clock", "hour")):
        return {"object": "clock", "text": "12:00", "action": "watch", "pose": "stand", "light": "night"}
    if any(k in text for k in ("sleep", "slept", "bed", "woke", "dream")):
        return {"object": "bed", "text": "", "action": "sleep", "pose": "lie", "light": "night"}
    if any(k in text for k in ("dog", "biscuit", "foot")):
        return {"object": "dog", "text": "", "action": "sit", "pose": "sit", "light": "day"}
    if any(k in text for k in ("lantern", "men", "hunt")):
        return {"object": "lantern", "text": "", "action": "walk", "pose": "walk", "light": "night"}
    if any(k in text for k in ("marker", "wrote", "arm", "remember")):
        return {"object": "marker", "text": "", "action": "write", "pose": "stand", "light": "day"}
    if any(k in text for k in ("door", "knocked", "shut")):
        return {"object": "door", "text": "", "action": "open", "pose": "stand", "light": "night"}
    if "town" in text:
        return {"object": "street", "text": "", "action": "establish", "pose": "stand", "light": "day"}
    return {"object": "none", "text": "", "action": "idle", "pose": "stand", "light": "day"}


def read_json(path):
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)


def pcm_from_reply(reply):
    out = b""
    for part in ((reply.get("candidates") or [{}])[0].get("content") or {}).get("parts", []):
        inline = part.get("inlineData") or part.get("inline_data") or {}
        if not inline.get("data"):
            continue
        import base64
        raw = base64.b64decode(inline["data"])
        if raw[:4] == b"RIFF":
            import io
            with wave.open(io.BytesIO(raw), "rb") as wav:
                raw = wav.readframes(wav.getnframes())
        out += raw
    return out


def synth(text, voice, model, style):
    url = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent"
    body = {
        "contents": [{"parts": [{"text": (style + ":\n" + text) if style else text}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}},
        },
    }
    req = urllib.request.Request(
        url,
        json.dumps(body).encode("utf-8"),
        {"Content-Type": "application/json", "x-goog-api-key": os.environ.get("GEMINI_API_KEY", "")},
    )
    reply = None
    last_error = ""
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=180) as resp:
                reply = json.load(resp)
            break
        except urllib.error.HTTPError as exc:
            last_error = "HTTP " + str(exc.code) + ": " + exc.read().decode("utf-8", errors="ignore")[:200]
            if exc.code in (429, 500, 503) and attempt < 4:
                time.sleep(5 * (attempt + 1))
                continue
            raise RuntimeError(last_error)
        except Exception as exc:
            last_error = str(exc)[:300]
            if attempt < 4:
                time.sleep(5 * (attempt + 1))
                continue
            raise RuntimeError(last_error)
    if reply is None:
        raise RuntimeError(last_error or "TTS indisponible")
    pcm = pcm_from_reply(reply)
    if len(pcm) < SR:
        raise RuntimeError("réponse TTS vide")
    return pcm


@app.function(
    image=image,
    secrets=[secret],
    volumes={"/stories": stories, "/media": media},
    timeout=1800,
)
def f02_voice(sid, language="en"):
    if language not in ("en", "fr", "de"):
        return {"ok": False, "error": "langue requise : en | fr | de", "verdict": "REJECT"}
    story_path = "/stories/story_" + sid + ".json"
    if not os.path.isfile(story_path):
        return {"ok": False, "error": "story introuvable", "verdict": "REJECT"}
    story = read_json(story_path)
    narration = story.get("narration") or []
    lines = []
    for item in narration:
        text = item.get("text", "") if isinstance(item, dict) else str(item)
        if text.strip():
            lines.append(text.strip())
    if not lines:
        return {"ok": False, "error": "narration vide", "verdict": "REJECT"}

    voice = os.environ.get("GEMINI_TTS_VOICE_" + language.upper(), os.environ.get("GEMINI_TTS_VOICE", "Puck"))
    model = os.environ.get("GEMINI_TTS_MODEL", "gemini-2.5-flash-preview-tts")
    script = "\n".join(lines)
    try:
        pcm = synth(script, voice, model, "")
    except RuntimeError as exc:
        message = str(exc)
        retryable = any(token in message for token in ("HTTP 429", "HTTP 500", "HTTP 503", "vide", "indisponible"))
        return {
            "ok": False,
            "error": message,
            "verdict": "REJECT",
            "gaps": ["tts_unavailable"],
            "retry": retryable,
        }

    raw_wav = "/media/raw_" + sid + ".wav"
    with wave.open(raw_wav, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(SR)
        wav.writeframes(pcm)

    voice_wav = "/media/voice_" + sid + ".wav"
    filt = (
        "asetrate=44100*{:.6f},aresample=44100,atempo={:.6f},"
        "silenceremove=start_periods=1:start_duration=0.05:start_threshold=-50dB:"
        "stop_periods=-1:stop_duration=0.25:stop_threshold=-45dB,"
        "loudnorm=I=-14:TP=-1.5:LRA=11"
    ).format(PITCH, ATEMPO)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", raw_wav, "-af", filt, "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", voice_wav],
        check=True,
    )

    align_wav = "/media/align_" + sid + ".wav"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", voice_wav, "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", align_wav],
        check=True,
    )
    import numpy as np
    from faster_whisper import WhisperModel
    with wave.open(align_wav, "rb") as aligned:
        align_rate = aligned.getframerate()
        align_frames = aligned.readframes(aligned.getnframes())
    audio = np.frombuffer(align_frames, dtype=np.int16).astype(np.float32) / 32768.0
    whisper = WhisperModel("small", device="cpu", compute_type="int8")
    segments, _ = whisper.transcribe(audio, language=language, word_timestamps=True)
    words = []
    for segment in segments:
        for word in segment.words or []:
            words.append({
                "text": str(word.word).strip(),
                "start": round(float(word.start), 3),
                "end": round(float(word.end), 3),
                "confidence": round(float(word.probability), 3),
            })
    words = [w for w in words if w["end"] > w["start"] and w["text"]]
    expected_words = len(re.findall(r"\b\w+\b", " ".join(lines)))
    if len(words) < max(5, int(expected_words * 0.6)):
        return {
            "ok": False,
            "error": "tts_too_short",
            "expected_words": expected_words,
            "got_words": len(words),
            "verdict": "REJECT",
            "gaps": ["tts_too_short"],
            "retry": True,
        }

    shots = []
    for i in range(0, len(words), 3):
        group = words[i : i + 3]
        t0 = max(0.0, group[0]["start"] - 0.05)
        t1 = min(group[-1]["end"] + 0.15, t0 + 2.5)
        if t1 - t0 < 0.5:
            t1 = t0 + 0.5
        shots.append({
            "id": len(shots) + 1,
            "t0": round(t0, 3),
            "t1": round(t1, 3),
            "set": "street_400m",
            "camera": {"move": "pushIn", "yaw": -0.2, "pitch": 0.0, "lens": 35, "fit_box": "head"},
            "cast": ["narrator"],
            "face": {"expression": "neutral", "talk": True, "blink": True, "look": [0, 0]},
            "props": [],
            "sfx": [],
            "scene": scene_for(" ".join(w["text"] for w in group)),
            "caption": " ".join(w["text"] for w in group),
        })

    duration = len(audio) / float(align_rate) + 0.5
    voice_doc = {
        "schema_version": "roblox.voice.v1",
        "language": language,
        "voice_id": voice,
        "pitch_multiplier": PITCH,
        "speed_multiplier": SPEED,
        "audio_url": "https://nickzabi90--roblox-files-api.us-east.modal.run/dl/voice_" + sid + ".wav",
        "duration_s": round(duration, 3),
        "words": words,
        "silence_crosscheck": "ffmpeg silenceremove start -50dB + internal -45dB/0.25s, re-aligned after cut",
        "mix_lufs": -14,
        "sfx_after_word": True,
        "gaps": [],
        "verdict": "KEEP",
    }
    shots_doc = {
        "schema_version": "roblox.shots.v1",
        "size": [1080, 1920],
        "fps": 30,
        "duration_s": round(duration, 3),
        "shots": shots,
        "transitions": ["cut", "whip"],
        "caption_baseline": 0.71,
        "green": {"renderer": "three.js", "engine": "modal_gpu", "deterministic": True},
        "gaps": [],
        "verdict": "KEEP",
    }
    write_json("/media/voice_" + sid + ".json", voice_doc)
    write_json("/media/shots_" + sid + ".json", shots_doc)
    media.commit()
    return {
        "ok": True,
        "id": sid,
        "duration_s": round(duration, 3),
        "word_count": len(words),
        "shot_count": len(shots),
        "verdict": "KEEP",
    }


@app.function(image=image, volumes={"/stories": stories, "/media": media}, timeout=600)
def upload_test(sid, story_json, audio_b64):
    import base64
    with open("/stories/story_" + sid + ".json", "w", encoding="utf-8") as fh:
        fh.write(story_json)
    with open("/media/raw_" + sid + ".mp3", "wb") as fh:
        fh.write(base64.b64decode(audio_b64))
    stories.commit()
    media.commit()
    return {"ok": True, "sid": sid}


@app.function(image=image, volumes={"/stories": stories, "/media": media}, timeout=1800)
def f02_align(sid):
    import numpy as np
    from faster_whisper import WhisperModel

    story = read_json("/stories/story_" + sid + ".json")
    raw = "/media/raw_" + sid + ".mp3"
    if not os.path.isfile(raw):
        return {"ok": False, "error": "audio introuvable", "verdict": "REJECT"}
    language = story.get("language", "en")
    filt = (
        "asetrate=44100*{:.6f},aresample=44100,atempo={:.6f},"
        "silenceremove=start_periods=1:start_duration=0.05:start_threshold=-50dB:"
        "stop_periods=-1:stop_duration=0.25:stop_threshold=-45dB,"
        "loudnorm=I=-14:TP=-1.5:LRA=11"
    ).format(PITCH, ATEMPO)
    voice_wav = "/media/voice_" + sid + ".wav"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", raw, "-af", filt, "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", voice_wav],
        check=True,
    )
    align_wav = "/media/align_" + sid + ".wav"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", voice_wav, "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", align_wav],
        check=True,
    )
    with wave.open(align_wav, "rb") as aligned:
        rate = aligned.getframerate()
        frames = aligned.readframes(aligned.getnframes())
    audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    model = WhisperModel("small", device="cpu", compute_type="int8")
    segments, _ = model.transcribe(audio, language=language, word_timestamps=True)
    words = []
    for segment in segments:
        for word in segment.words or []:
            words.append({
                "text": str(word.word).strip(),
                "start": round(float(word.start), 3),
                "end": round(float(word.end), 3),
                "confidence": round(float(word.probability), 3),
            })
    words = [w for w in words if w["end"] > w["start"] and w["text"]]
    if not words:
        return {"ok": False, "error": "alignement vide", "verdict": "REJECT"}
    beats = story.get("beats") or []
    shots = []
    for i in range(0, len(words), 3):
        group = words[i : i + 3]
        t0 = max(0.0, group[0]["start"] - 0.05)
        t1 = min(group[-1]["end"] + 0.15, t0 + 2.5)
        if t1 - t0 < 0.5:
            t1 = t0 + 0.5
        beat = beats[len(shots) % len(beats)] if beats else {}
        shots.append({
            "id": len(shots) + 1,
            "t0": round(t0, 3),
            "t1": round(t1, 3),
            "set": beat.get("set", "street_400m"),
            "camera": beat.get("camera", {"move": "pushIn", "yaw": -0.2, "pitch": 0.0, "lens": 35, "fit_box": "head"}),
            "cast": beat.get("cast", ["narrator"]),
            "face": beat.get("face", {"expression": "neutral", "talk": True, "blink": True, "look": [0, 0]}),
            "props": beat.get("props", []),
            "sfx": beat.get("sfx", []),
            "scene": scene_for(" ".join(w["text"] for w in group)),
            "caption": " ".join(w["text"] for w in group),
        })
    duration = len(audio) / float(rate) + 0.5
    voice_doc = {
        "schema_version": "roblox.voice.v1",
        "language": language,
        "voice_id": "imported_mp3",
        "pitch_multiplier": PITCH,
        "speed_multiplier": SPEED,
        "audio_url": "https://nickzabi90--roblox-files-api.us-east.modal.run/dl/voice_" + sid + ".wav",
        "duration_s": round(duration, 3),
        "words": words,
        "silence_crosscheck": "ffmpeg silenceremove start -50dB + internal -45dB/0.25s, re-aligned after cut",
        "mix_lufs": -14,
        "sfx_after_word": True,
        "gaps": [],
        "verdict": "KEEP",
    }
    shots_doc = {
        "schema_version": "roblox.shots.v1",
        "size": [1080, 1920],
        "fps": 30,
        "duration_s": round(duration, 3),
        "shots": shots,
        "transitions": ["cut", "whip"],
        "caption_baseline": 0.71,
        "green": {"renderer": "three.js", "engine": "modal_gpu", "deterministic": True},
        "gaps": [],
        "verdict": "KEEP",
    }
    write_json("/media/voice_" + sid + ".json", voice_doc)
    write_json("/media/shots_" + sid + ".json", shots_doc)
    media.commit()
    return {
        "ok": True,
        "id": sid,
        "duration_s": round(duration, 3),
        "word_count": len(words),
        "shot_count": len(shots),
        "verdict": "KEEP",
    }
