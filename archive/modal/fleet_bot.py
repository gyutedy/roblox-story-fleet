import hashlib
import json
import os
import time
import urllib.parse
import urllib.request

import modal

from fleet_commands import (
    APP_BY_FRIGATE,
    COMMANDS,
    FN_BY_FRIGATE,
    FRIGATES,
    LANGUAGES,
    help_text,
    needs_gate,
    parse_run,
)

TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
ALLOWED = os.environ.get("TELEGRAM_ALLOWED_USER_ID", "").strip()
API = "https://api.telegram.org/bot" + TOKEN
CONFIG = modal.Dict.from_name("roblox-config", create_if_missing=True)
SPEND = modal.Dict.from_name("roblox-spend", create_if_missing=True)
STATE_KEYS = ("language", "chunks", "busy", "last", "current", "story_id", "premise")

state = {
    "language": "",
    "chunks": 1,
    "busy": False,
    "last": "",
    "current": "",
    "story_id": "",
    "premise": "",
}


def telegram(method, params=None, payload=None, timeout=60):
    url = API + "/" + method
    data = None
    headers = {}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    elif params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, data=data, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def send(text, markup=None):
    payload = {
        "chat_id": ALLOWED,
        "text": str(text)[:3900],
        "disable_web_page_preview": True,
    }
    if markup:
        payload["reply_markup"] = markup
    try:
        telegram("sendMessage", payload=payload)
    except Exception as exc:
        print("[tg] send failed: " + str(exc), flush=True)


def answer_callback(callback_id):
    try:
        telegram("answerCallbackQuery", payload={"callback_query_id": callback_id})
    except Exception:
        pass


def persist_now():
    try:
        d = modal.Dict.from_name("roblox-botstate", create_if_missing=True)
        for k in STATE_KEYS:
            d.put(k, state.get(k))
    except Exception:
        pass


def background(target, args=()):
    if os.environ.get("ROBLOX_SYNC") == "1":
        target(*args)
    else:
        import threading
        threading.Thread(target=target, args=args, daemon=True).start()


def story_id_for(premise, language):
    return hashlib.sha1((premise + "|" + language).encode("utf-8")).hexdigest()[:12]


def files_base():
    return "https://nickzabi90--roblox-files-api.us-east.modal.run"


def gate_status():
    return CONFIG.get("gate", "ouvert")


def budget_threshold(spend):
    value = spend.get("alert_threshold_usd", 1.0)
    try:
        return float(value)
    except (TypeError, ValueError):
        return 1.0


def budget_command():
    try:
        total = float(SPEND.get("total_usd", 0) or 0)
        runs = int(SPEND.get("runs", 0) or 0)
        seuil = budget_threshold(SPEND)
    except Exception as exc:
        send("Budget indisponible : " + str(exc)[:200])
        return
    ligne = "alertes désactivées" if seuil <= 0 else "seuil : {:.2f} $".format(seuil)
    send(
        "💳 Budget Roblox Fleet (estimé)\n"
        "jobs : {}\n".format(runs)
        + "coût total : ~{:.4f} $".format(total)
        + "\n" + ligne + "\nSolde réel : dashboard Modal."
    )


def threshold_command(text):
    parts = text.split()
    if len(parts) < 2:
        send("Usage : /seuil N  |  /seuil 0 pour désactiver")
        return
    try:
        n = float(parts[1].replace(",", "."))
    except ValueError:
        send("Usage : /seuil N  |  /seuil 0 pour désactiver")
        return
    SPEND.put("alert_threshold_usd", n)
    for key in ("alerted", "warned_80", "warned_95"):
        SPEND.put(key, False)
    send("Seuil fixé : {:.2f} $".format(n) if n > 0 else "Alertes budget désactivées.")


def status_command():
    busy = state.get("busy") or CONFIG.get("busy", False)
    gate = gate_status()
    current = state.get("current") or CONFIG.get("current", "aucune")
    last = state.get("last") or CONFIG.get("last_answer", "aucune")
    status = CONFIG.get("status", "done")
    if status == "attente":
        etat = "attente"
    elif busy:
        etat = "running"
    else:
        etat = "done"
    retry = modal.Dict.from_name("roblox-retry", create_if_missing=True)
    ligne_retry = ""
    if status == "attente" and retry.get("active", False):
        try:
            reste = max(0, int(float(retry.get("next_at", 0)) - time.time()))
        except (TypeError, ValueError):
            reste = 0
        ligne_retry = (
            "\nTentative : " + str(retry.get("attempt", 0))
            + "\nProchain essai : " + str(reste) + " s"
        )
    message = (
        "📊 Statut Roblox Fleet\n"
        "État : " + etat + "\n"
        "Frégate : " + str(current) + "\n"
        "Gate : " + str(gate) + "\n"
        "Langue : " + str(state.get("language") or "non choisie") + "\n"
        "Dernier : " + str(last)[:400] + ligne_retry
    )
    send(message)


def launch(key, premise=""):
    if state.get("busy") or CONFIG.get("busy", False):
        send("Une frégate est déjà en cours. Tape /statut.")
        return
    if needs_gate(key) and gate_status() != "valide":
        send("⛔ Gate non validé. Lance /gate puis /oui.")
        return
    modal.Dict.from_name("roblox-retry", create_if_missing=True).put("active", False)
    language = state.get("language") or ""
    sid = state.get("story_id") or ""
    if key == "F01":
        if not language:
            send("Choisis d'abord la langue : /langue en | fr | de")
            return
        if not premise:
            send("Donne la règle après /run F01.")
            return
        sid = story_id_for(premise, language)
        state["story_id"] = sid
        CONFIG.put("lang_" + sid, language)
    else:
        if not sid:
            send("Aucun story_id. Lance d'abord /run F01.")
            return
        language = CONFIG.get("lang_" + sid, "") or "en"
    state["busy"] = True
    state["current"] = key
    state["story_id"] = sid
    state["last"] = FRIGATES[key]
    CONFIG.put("busy", True)
    CONFIG.put("current", key)
    CONFIG.put("status", "started")
    persist_now()
    send(FRIGATES[key] + "\n→ job lancé sur Modal.")
    try:
        job = modal.Function.from_name("roblox-bot-web", "run_job")
        job.spawn(key, premise, language, sid)
        state["last"] = "job " + key + " lancé"
    except Exception as exc:
        state["busy"] = False
        CONFIG.put("busy", False)
        CONFIG.put("status", "error")
        state["last"] = "error: " + str(exc)[:200]
        send("⛔ Lancement impossible : " + str(exc)[:300])
    finally:
        persist_now()


def gate_command():
    sid = state.get("story_id", "")
    base = files_base()
    send(
        "Gate — livrables à valider\n"
        "Script : " + base + "/dl/story_" + sid + ".json\n"
        "Voix : " + base + "/dl/voice_" + sid + ".json\n"
        "Storyboard : " + base + "/dl/storyboard_" + sid + ".jpg\n\n"
        "Réponds /oui ou /non."
    )


def abort_command():
    retry = modal.Dict.from_name("roblox-retry", create_if_missing=True)
    retry.put("active", False)
    retry.put("attempt", 0)
    state["busy"] = False
    CONFIG.put("busy", False)
    CONFIG.put("status", "error")
    persist_now()
    send("Job et retries arrêtés. Vérifie /statut dans Modal.")


def handle_callback(data, callback_id):
    answer_callback(callback_id)
    if data.startswith("gate:"):
        choice = data.split(":", 1)[1]
        CONFIG.put("gate", "valide" if choice == "oui" else "ouvert")
        send("Gate " + ("validé." if choice == "oui" else "rejeté."))
    elif data.startswith("perm:"):
        send("Approbation reçue : " + data)


def handle_message(message):
    chat_id = str((message.get("chat") or {}).get("id", ""))
    if ALLOWED and chat_id != ALLOWED:
        return
    text = (message.get("text") or "").strip()
    lowered = text.lower()

    if lowered in ("/start", "/aide", "/help", ""):
        send(help_text())
        return
    if lowered in ("/statut", "/status"):
        status_command()
        return
    if lowered in ("/budget", "/cout"):
        budget_command()
        return
    if lowered.startswith("/seuil") or lowered.startswith("/limite"):
        threshold_command(text)
        return
    if lowered in ("/gate",):
        gate_command()
        return
    if lowered in ("/oui", "oui"):
        CONFIG.put("gate", "valide")
        send("Gate validé. Tu peux lancer la frégate suivante.")
        return
    if lowered in ("/non", "non"):
        CONFIG.put("gate", "ouvert")
        send("Gate rejeté. Retour à l'étape précédente.")
        return
    if lowered in ("/abort", "/stop"):
        abort_command()
        return
    if lowered in ("/deploy",):
        send("Déploiement : exécute deploy_all.py depuis un shell autorisé. Aucun job local.")
        return
    if lowered.startswith("/langue") or lowered.startswith("/language"):
        parts = text.split()
        choice = parts[1][:2].lower() if len(parts) >= 2 else ""
        if choice in LANGUAGES:
            state["language"] = choice
            persist_now()
            send("Langue : " + choice)
        else:
            send("Usage : /langue en | fr | de")
        return
    if lowered.startswith("/run"):
        key, premise = parse_run(text)
        if not key:
            send("Usage : /run F01 <règle> | /run F02 | F03 | F04")
            return
        if key == "F01":
            state["premise"] = premise
            if not (state.get("language") or ""):
                send("Choisis d'abord la langue : /langue en | fr | de")
                return
        launch(key, premise)
        return
    if not text.startswith("/"):
        state["premise"] = text
        if state.get("language"):
            state["story_id"] = story_id_for(text, state["language"])
            send("Règle enregistrée. Lance /run F01 pour générer 10 titres et le script.")
        else:
            send("Règle enregistrée. Choisis d'abord la langue : /langue en | fr | de")
        persist_now()
        return
    send("Commande inconnue. Tape /aide.")
