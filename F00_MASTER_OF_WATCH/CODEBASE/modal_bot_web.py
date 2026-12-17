import os
import time

import modal

APP_NAME = "roblox-bot-web"
HERE = os.path.dirname(os.path.abspath(__file__))

app = modal.App(APP_NAME)

image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install("modal", "fastapi[standard]", "httpx")
    .add_local_file(os.path.join(HERE, "fleet_commands.py"), "/root/fleet_commands.py", copy=True)
    .add_local_file(os.path.join(HERE, "fleet_bot.py"), "/root/fleet_bot.py", copy=True)
    .add_local_file(os.path.join(HERE, "bot_state.py"), "/root/bot_state.py", copy=True)
)

_secret = modal.Secret.from_name("roblox-telegram")
CONFIG = modal.Dict.from_name("roblox-config", create_if_missing=True)
RETRY = modal.Dict.from_name("roblox-retry", create_if_missing=True)
STATE_KEYS = ("language", "chunks", "busy", "last", "current", "story_id", "premise")


def backoff_seconds(attempt):
    steps = (30, 120, 600, 900)
    return steps[min(max(attempt - 1, 0), len(steps) - 1)]


@app.function(image=image, secrets=[_secret], timeout=900)
def waiter(delay, key, premise, language, sid):
    time.sleep(delay)
    if not RETRY.get("active", True):
        return
    run_job.spawn(key, premise, language, sid)


@app.function(image=image, secrets=[_secret], timeout=3600)
def run_job(key, premise, language, sid):
    from fleet_commands import APP_BY_FRIGATE, FN_BY_FRIGATE

    state_dict = modal.Dict.from_name("roblox-botstate", create_if_missing=True)
    try:
        fn = modal.Function.from_name(APP_BY_FRIGATE[key], FN_BY_FRIGATE[key])
        if key == "F01":
            result = fn.remote(premise, language, sid)
        elif key == "F02":
            result = fn.remote(sid, language)
        elif key == "F03":
            result = fn.remote(sid)
        else:
            result = fn.remote(sid)
        if isinstance(result, dict) and result.get("retry"):
            attempt = int(RETRY.get("attempt", 0) or 0) + 1
            delay = backoff_seconds(attempt)
            RETRY.put("active", True)
            RETRY.put("attempt", attempt)
            RETRY.put("key", key)
            RETRY.put("premise", premise)
            RETRY.put("language", language)
            RETRY.put("sid", sid)
            RETRY.put("next_at", time.time() + delay)
            RETRY.put("last_error", str(result.get("error", ""))[:300])
            CONFIG.put("status", "attente")
            CONFIG.put("busy", True)
            CONFIG.put(
                "last_answer",
                "tentative " + str(attempt) + " échouée (" + str(result.get("error", ""))[:160]
                + ") — prochain essai dans " + str(delay) + " s",
            )
            state_dict.put("busy", True)
            state_dict.put("last", CONFIG.get("last_answer", "")[:400])
            waiter.spawn(delay, key, premise, language, sid)
            return CONFIG.get("last_answer", "")
        RETRY.put("active", False)
        RETRY.put("attempt", 0)
        summary = str(result)[:600]
        CONFIG.put("status", "done")
        CONFIG.put("busy", False)
        CONFIG.put("last_answer", summary)
        state_dict.put("busy", False)
        state_dict.put("last", summary[:400])
        if key == "F01":
            state_dict.put("language", "")
        if key in ("F01", "F03"):
            CONFIG.put("gate", "ouvert")
        return summary
    except Exception as exc:
        RETRY.put("active", False)
        RETRY.put("attempt", 0)
        summary = "error: " + str(exc)[:600]
        CONFIG.put("status", "error")
        CONFIG.put("last_answer", summary)
        CONFIG.put("busy", False)
        state_dict.put("busy", False)
        state_dict.put("last", summary[:400])
        if key == "F01":
            state_dict.put("language", "")
        return summary


@app.function(image=image, secrets=[_secret], timeout=3600)
def process_update(update):
    os.environ["ROBLOX_SYNC"] = "1"
    import sys
    sys.path.insert(0, "/root")
    import fleet_bot as bot
    import bot_state

    allowed = os.environ.get("TELEGRAM_ALLOWED_USER_ID", "").strip()
    callback = update.get("callback_query")
    if callback:
        user = str((callback.get("from") or {}).get("id", ""))
        if allowed and user not in [x.strip() for x in allowed.split(",") if x.strip()]:
            return
        bot_state.hydrate(bot.state, "roblox-botstate", STATE_KEYS)
        try:
            bot.handle_callback(callback.get("data", ""), callback.get("id", ""))
        except Exception as exc:
            print("[webhook] callback: " + str(exc), flush=True)
        finally:
            bot_state.flush(bot.state, "roblox-botstate", STATE_KEYS)
        return

    msg = update.get("message") or {}
    if not msg:
        return
    chat_id = str((msg.get("chat") or {}).get("id", ""))
    CONFIG.put("last_chat_id", chat_id)
    CONFIG.put("last_text", (msg.get("text") or "")[:120])
    user = str((msg.get("from") or {}).get("id", ""))
    if allowed and user not in [x.strip() for x in allowed.split(",") if x.strip()]:
        return
    bot_state.hydrate(bot.state, "roblox-botstate", STATE_KEYS)
    try:
        bot.handle_message(msg)
    except Exception as exc:
        print("[webhook] handle_message: " + str(exc), flush=True)
        try:
            bot.send("Erreur interne : " + str(exc)[:300])
        except Exception:
            pass
    finally:
        bot_state.flush(bot.state, "roblox-botstate", STATE_KEYS)


@app.function(image=image, secrets=[_secret], timeout=120)
@modal.asgi_app()
def webhook():
    from fastapi import FastAPI, Request
    from fastapi.responses import JSONResponse

    web = FastAPI()

    @web.get("/")
    def root():
        return {"ok": True, "service": APP_NAME}

    @web.post("/tg")
    async def tg(request: Request):
        expected = CONFIG.get("tg_webhook_secret", "")
        if expected and request.headers.get("x-telegram-bot-api-secret-token", "") != expected:
            return JSONResponse({"ok": False, "error": "bad secret"}, status_code=403)
        try:
            update = await request.json()
        except Exception:
            return JSONResponse({"ok": False, "error": "bad json"}, status_code=400)
        await process_update.spawn.aio(update)
        return {"ok": True}

    return web


@app.function(image=image, secrets=[_secret], timeout=60)
def register_webhook(web_url=""):
    import json
    import secrets
    import urllib.parse
    import urllib.request

    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    if not token:
        return {"ok": False, "error": "TELEGRAM_BOT_TOKEN absent du secret"}
    wh_secret = CONFIG.get("tg_webhook_secret") or secrets.token_urlsafe(24)
    CONFIG.put("tg_webhook_secret", wh_secret)
    if not web_url:
        web_url = webhook.get_web_url()
    hook = web_url.rstrip("/") + "/tg"
    query = urllib.parse.urlencode({"url": hook, "secret_token": wh_secret})
    try:
        with urllib.request.urlopen(
            "https://api.telegram.org/bot" + token + "/setWebhook?" + query, timeout=30
        ) as resp:
            data = json.load(resp)
        return {"ok": bool(data.get("ok")), "url": hook, "desc": data.get("description", "")}
    except Exception as exc:
        return {"ok": False, "error": str(exc)[:300]}


@app.function(image=image, secrets=[_secret], timeout=60)
def get_updates():
    import json
    import urllib.request

    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    if not token:
        return {"ok": False, "error": "token absent"}
    url = "https://api.telegram.org/bot" + token + "/getUpdates?timeout=5"
    try:
        with urllib.request.urlopen(url, timeout=20) as resp:
            data = json.load(resp)
        out = []
        for item in data.get("result", []):
            msg = item.get("message") or {}
            out.append({
                "update_id": item.get("update_id"),
                "chat_id": (msg.get("chat") or {}).get("id"),
                "text": msg.get("text", ""),
            })
        return {"ok": True, "updates": out}
    except Exception as exc:
        return {"ok": False, "error": str(exc)[:200]}


@app.function(image=image, secrets=[_secret], timeout=60)
def webhook_info():
    import json
    import urllib.error
    import urllib.request

    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    if not token:
        return {"ok": False, "error": "token absent"}
    try:
        with urllib.request.urlopen(
            "https://api.telegram.org/bot" + token + "/getWebhookInfo", timeout=20
        ) as resp:
            return json.load(resp)
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="ignore")[:200]
        return {"ok": False, "status": exc.code, "body": body, "token_len": len(token)}
    except Exception as exc:
        return {"ok": False, "error": str(exc)[:300]}
