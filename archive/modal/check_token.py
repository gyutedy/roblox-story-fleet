import json
import os
import urllib.error
import urllib.request

import modal

app = modal.App("roblox-check-token")
image = modal.Image.debian_slim(python_version="3.12")
secret = modal.Secret.from_name("roblox-telegram")


@app.function(image=image, secrets=[secret], timeout=60)
def check():
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    if not token:
        return {"ok": False, "error": "token absent"}
    url = "https://api.telegram.org/bot" + token + "/getMe"
    try:
        with urllib.request.urlopen(url, timeout=20) as resp:
            data = json.load(resp)
        return {"ok": bool(data.get("ok")), "username": (data.get("result") or {}).get("username", ""), "token_len": len(token)}
    except urllib.error.HTTPError as exc:
        return {
            "ok": False,
            "status": exc.code,
            "body": exc.read().decode("utf-8", errors="ignore")[:200],
            "token_len": len(token),
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc)[:200], "token_len": len(token)}
