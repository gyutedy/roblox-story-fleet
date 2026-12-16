import os
import subprocess
import sys


def required(name):
    value = os.environ.get(name, "").strip()
    if not value:
        print("variable manquante : " + name, file=sys.stderr)
        raise SystemExit(1)
    return value


def create(name, pairs):
    command = ["modal", "secret", "create", name]
    for key, value in pairs:
        command.append(key + "=" + value)
    result = subprocess.run(command)
    if result.returncode != 0:
        print("secret non créé : " + name, file=sys.stderr)
        return False
    return True


telegram = [
    ("TELEGRAM_BOT_TOKEN", required("TELEGRAM_BOT_TOKEN")),
    ("TELEGRAM_ALLOWED_USER_ID", required("TELEGRAM_ALLOWED_USER_ID")),
]
llm = [
    ("GEMINI_API_KEY", required("GEMINI_API_KEY")),
]
model = os.environ.get("GEMINI_MODEL", "").strip()
tts_model = os.environ.get("GEMINI_TTS_MODEL", "").strip()
tts_voice = os.environ.get("GEMINI_TTS_VOICE", "").strip()
if model:
    llm.append(("GEMINI_MODEL", model))
if tts_model:
    llm.append(("GEMINI_TTS_MODEL", tts_model))
if tts_voice:
    llm.append(("GEMINI_TTS_VOICE", tts_voice))

ok = create("roblox-telegram", telegram) and create("roblox-llm", llm)
nim = os.environ.get("NVIDIA_API_KEY", "").strip()
if nim.lower().startswith("bearer "):
    nim = nim[7:].strip()
if nim:
    ok = create("roblox-nim", [("NVIDIA_API_KEY", nim)]) and ok
raise SystemExit(0 if ok else 1)
