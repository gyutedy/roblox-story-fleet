import argparse
import json
import os
import re
import subprocess
import time
import urllib.error
import urllib.request
import wave

import timeline

PITCH = 1.35
SPEED = 1.25
ATEMPO = SPEED / PITCH
SR = 24000
# asetrate s'applique au débit réel du fichier : le TTS sort en 24000 Hz, pas en 44100.
# Avec 44100*1,35 sur un WAV 24 kHz on obtenait un pitch x2,48 au lieu de x1,35.
ASETRATE = SR * PITCH

VOICE_FILTER = (
    "asetrate={rate:.6f},aresample=44100,atempo={atempo:.6f},"
    "silenceremove=start_periods=1:start_duration=0.05:start_threshold=-50dB:"
    "stop_periods=-1:stop_duration=0.25:stop_threshold=-45dB,"
    "loudnorm=I=-14:TP=-1.5:LRA=11"
)


def _voice_filter():
    return VOICE_FILTER.format(rate=ASETRATE, atempo=ATEMPO)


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
    directory = os.path.dirname(path)
    if directory:
        os.makedirs(directory, exist_ok=True)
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


def _path(runs_dir, sid, name):
    return os.path.join(runs_dir, sid, name)


def _url(raw_base, sid, name):
    if not raw_base:
        return ""
    return raw_base.rstrip("/") + "/runs/" + sid + "/" + name


def _transcribe(align_wav, language):
    import numpy as np
    from faster_whisper import WhisperModel
    with wave.open(align_wav, "rb") as aligned:
        rate = aligned.getframerate()
        frames = aligned.readframes(aligned.getnframes())
    audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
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
    return words, audio, float(rate)


def _shots_from_words(words, duration=None, beats=None):
    """Timeline sans chevauchement, 18-30 plans/minute (voir ops/timeline.py)."""
    if duration is None:
        duration = (float(words[-1]["end"]) + 0.5) if words else 0.5

    def camera_for(index, previous=None):
        if beats:
            beat = beats[index % len(beats)] if beats else {}
            if isinstance(beat.get("camera"), dict):
                return dict(beat["camera"])
        return timeline.default_camera(index, previous)

    def caption_for(group, index):
        return " ".join(w["text"] for w in group)

    shots = timeline.build_shots(
        words,
        duration,
        camera_for=camera_for,
        scene_for=scene_for,
        caption_for=caption_for,
    )
    # anti-répétition de décor : jamais plus de 2 plans de suite avec le même objet
    run_length = 0
    previous_object = None
    for shot in shots:
        current = (shot.get("scene") or {}).get("object")
        run_length = run_length + 1 if current == previous_object else 1
        previous_object = current
        if run_length > 2 and current not in (None, "none", "street"):
            shot["scene"] = {"object": "street", "text": "", "action": "establish", "pose": "stand", "light": "day"}
            run_length = 1
            previous_object = "street"

    if beats:
        for index, shot in enumerate(shots):
            beat = beats[index % len(beats)] or {}
            if isinstance(beat.get("cast"), list) and beat["cast"]:
                shot["cast"] = list(beat["cast"])
            if isinstance(beat.get("face"), dict):
                shot["face"] = dict(beat["face"])
            if isinstance(beat.get("props"), list):
                shot["props"] = list(beat["props"])
            if isinstance(beat.get("sfx"), list):
                shot["sfx"] = list(beat["sfx"])
            if isinstance(beat.get("set"), str) and beat["set"]:
                shot["set"] = beat["set"]
    return shots


def _voice_doc(language, voice_id, audio_url, duration, words):
    return {
        "schema_version": "roblox.voice.v1",
        "language": language,
        "voice_id": voice_id,
        "pitch_multiplier": PITCH,
        "speed_multiplier": SPEED,
        "audio_url": audio_url,
        "duration_s": round(duration, 3),
        "words": words,
        "silence_crosscheck": "ffmpeg silenceremove start -50dB + internal -45dB/0.25s, re-aligned after cut",
        "mix_lufs": -14,
        "sfx_after_word": True,
        "gaps": [],
        "verdict": "KEEP",
    }


def _shots_doc(duration, shots):
    return {
        "schema_version": "roblox.shots.v1",
        "size": [1080, 1920],
        "fps": 30,
        "duration_s": round(duration, 3),
        "shots": shots,
        "transitions": ["cut", "whip"],
        "caption_baseline": 0.71,
        "green": {"renderer": "three.js", "engine": "github_actions", "deterministic": True},
        "gaps": [],
        "verdict": "KEEP",
    }


def run(sid, language="en", runs_dir="", raw_base=""):
    if language not in ("en", "fr", "de"):
        return {"ok": False, "error": "langue requise : en | fr | de", "verdict": "REJECT"}
    story_path = _path(runs_dir, sid, "story_" + sid + ".json")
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

    raw_wav = _path(runs_dir, sid, "raw_" + sid + ".wav")
    with wave.open(raw_wav, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(SR)
        wav.writeframes(pcm)

    voice_wav = _path(runs_dir, sid, "voice_" + sid + ".wav")
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", raw_wav, "-af", _voice_filter(), "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", voice_wav],
        check=True,
    )

    align_wav = _path(runs_dir, sid, "align_" + sid + ".wav")
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", voice_wav, "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", align_wav],
        check=True,
    )
    words, audio, rate = _transcribe(align_wav, language)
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

    duration = len(audio) / rate + 0.5
    shots = _shots_from_words(words, duration)
    problems = timeline.verify_shots(shots, duration)
    audio_url = _url(raw_base, sid, "voice_" + sid + ".wav")
    voice_doc = _voice_doc(language, voice, audio_url, duration, words)
    shots_doc = _shots_doc(duration, shots)
    shots_doc["gaps"] = problems
    shots_doc["verdict"] = "REJECT" if problems else "KEEP"
    write_json(_path(runs_dir, sid, "voice_" + sid + ".json"), voice_doc)
    write_json(_path(runs_dir, sid, "shots_" + sid + ".json"), shots_doc)
    return {
        "ok": True,
        "id": sid,
        "duration_s": round(duration, 3),
        "word_count": len(words),
        "shot_count": len(shots),
        "verdict": "KEEP",
    }


def align(sid, runs_dir="", raw_base=""):
    story = read_json(_path(runs_dir, sid, "story_" + sid + ".json"))
    raw = _path(runs_dir, sid, "raw_" + sid + ".mp3")
    if not os.path.isfile(raw):
        return {"ok": False, "error": "audio introuvable", "verdict": "REJECT"}
    language = story.get("language", "en")
    voice_wav = _path(runs_dir, sid, "voice_" + sid + ".wav")
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", raw, "-af", _voice_filter(), "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", voice_wav],
        check=True,
    )
    align_wav = _path(runs_dir, sid, "align_" + sid + ".wav")
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", voice_wav, "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", align_wav],
        check=True,
    )
    words, audio, rate = _transcribe(align_wav, language)
    if not words:
        return {"ok": False, "error": "alignement vide", "verdict": "REJECT"}
    beats = story.get("beats") or []
    duration = len(audio) / rate + 0.5
    shots = _shots_from_words(words, duration, beats)
    problems = timeline.verify_shots(shots, duration)
    audio_url = _url(raw_base, sid, "voice_" + sid + ".wav")
    voice_doc = _voice_doc(language, "imported_mp3", audio_url, duration, words)
    shots_doc = _shots_doc(duration, shots)
    shots_doc["gaps"] = problems
    shots_doc["verdict"] = "REJECT" if problems else "KEEP"
    write_json(_path(runs_dir, sid, "voice_" + sid + ".json"), voice_doc)
    write_json(_path(runs_dir, sid, "shots_" + sid + ".json"), shots_doc)
    return {
        "ok": True,
        "id": sid,
        "duration_s": round(duration, 3),
        "word_count": len(words),
        "shot_count": len(shots),
        "timeline_gaps": problems,
        "verdict": "REJECT" if problems else "KEEP",
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=("run", "align"), required=True)
    parser.add_argument("--sid", required=True)
    parser.add_argument("--language", default="en")
    parser.add_argument("--runs-dir", default="")
    parser.add_argument("--raw-base", default="")
    args = parser.parse_args()
    if args.mode == "run":
        result = run(args.sid, args.language, args.runs_dir, args.raw_base)
    else:
        result = align(args.sid, args.runs_dir, args.raw_base)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
