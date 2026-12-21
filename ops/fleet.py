import argparse
import datetime
import hashlib
import json
import os
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RUNS = ROOT / "runs"
STATE_PATH = RUNS / "state.json"
CODEBASE = ROOT / "F03_FULGUR" / "CODEBASE"
LANGUAGES = ("en", "fr", "de")

DEFAULT_STATE = {
    "schema_version": "roblox.fleet.v1",
    "language": "",
    "premise": "",
    "sid": "",
    "story_id": "",
    "busy": False,
    "current": "",
    "gate": "ouvert",
    "status": "done",
    "last": "",
    "alert_threshold_usd": 1.0,
    "total_usd": 0.0,
    "runs": 0,
    "last_elapsed_s": 0.0,
    "updated_at": "",
}


def load_state():
    state = dict(DEFAULT_STATE)
    if STATE_PATH.is_file():
        with open(STATE_PATH, "r", encoding="utf-8") as fh:
            state.update(json.load(fh))
    return state


def save_state(state):
    RUNS.mkdir(parents=True, exist_ok=True)
    state["updated_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    tmp = STATE_PATH.with_name(STATE_PATH.name + ".tmp")
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(state, fh, ensure_ascii=False, indent=2)
    os.replace(tmp, STATE_PATH)


def telegram(text):
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    chat = os.environ.get("TELEGRAM_ALLOWED_USER_ID", "").split(",")[0].strip()
    if not token or not chat:
        return
    body = json.dumps({
        "chat_id": chat,
        "text": str(text)[:3900],
        "disable_web_page_preview": True,
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.telegram.org/bot" + token + "/sendMessage",
        body,
        {"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            resp.read()
    except Exception:
        return


def sid_for(premise, language):
    return hashlib.sha1((str(premise) + "|" + str(language)).encode("utf-8")).hexdigest()[:12]


def repository():
    return os.environ.get("GITHUB_REPOSITORY", "gyutedy/roblox-story-fleet").strip()


def raw_base():
    return "https://raw.githubusercontent.com/" + repository() + "/main"


def release_base(sid):
    return "https://github.com/" + repository() + "/releases/download/" + sid


def summarize(result, stage, sid):
    if not isinstance(result, dict):
        return stage + " " + str(result)[:400]
    parts = [stage + " " + str(result.get("verdict", "done"))]
    for key in ("title_count", "chosen_title", "title_rank", "duration_s", "word_count", "shot_count",
                "frames", "expected_frames", "timeline_gaps", "blocking_gaps", "mode", "all_ok", "sheet", "url", "video_url", "wide_url", "sheet_url"):
        if key in result:
            parts.append(key + ": " + str(result[key]))
    titles = result.get("titles")
    if isinstance(titles, list) and titles:
        parts.append("titres :")
        for index, title in enumerate(titles[:10]):
            parts.append("  " + str(index + 1) + ". " + str(title)[:90])
        parts.append("Choisis avec /titre N")
    if result.get("error"):
        parts.append("error: " + str(result["error"])[:200])
    if result.get("gaps"):
        parts.append("gaps: " + str(result["gaps"])[:200])
    return "\n".join(parts)


def run_stage(state, stage, premise, language, sid, limit, frames="", anchors=False, outdoor=False, maison=False):
    if state.get("busy") and state.get("status") in ("running", "started"):
        state["status"] = "busy"
        state["last"] = "Une frégate est déjà en cours. Tape /statut."
        return state
    if stage in ("F02", "F03", "F04") and state.get("gate") != "valide":
        state["status"] = "gate_required"
        state["last"] = "Gate non validé. Lance /gate puis /oui."
        return state

    if stage == "F01":
        if language not in LANGUAGES:
            state["status"] = "error"
            state["last"] = "Choisis d'abord la langue : /langue en | fr | de"
            return state
        if not premise:
            state["status"] = "error"
            state["last"] = "Donne la règle après /run F01."
            return state
        state["language"] = language
        state["premise"] = premise
        sid = sid or sid_for(premise, language)
    else:
        sid = sid or state.get("story_id") or state.get("sid") or ""
        language = language or state.get("language") or "en"
        if not sid:
            state["status"] = "error"
            state["last"] = "Aucun story_id. Lance d'abord /run F01."
            return state

    state["sid"] = sid
    state["story_id"] = sid
    state["busy"] = True
    state["current"] = stage
    state["status"] = "running"
    state["last"] = stage + " lancé sur GitHub Actions."
    save_state(state)
    started_at = time.time()

    out_dir = RUNS / sid
    out_dir.mkdir(parents=True, exist_ok=True)
    try:
        if stage == "F01":
            import story
            result = story.run(premise, language, sid, str(out_dir), raw_base())
        elif stage == "F02":
            import voice
            result = voice.run(sid, language, str(RUNS), raw_base())
        elif stage == "F03":
            import render
            if outdoor:
                result = render.run_probe(sid, "2", str(RUNS), str(CODEBASE),
                                          shots_doc=render.staged_shots(str(CODEBASE), mode="outdoor"))
            elif anchors == "maison" or maison:
                result = render.run_probe(sid, "4", str(RUNS), str(CODEBASE),
                                          shots_doc=render.staged_shots(str(CODEBASE), mode="maison"))
            elif anchors:
                result = render.run_probe(sid, "4", str(RUNS), str(CODEBASE),
                                          shots_doc=render.staged_shots(str(CODEBASE)))
            elif frames:
                result = render.run_probe(sid, frames, str(RUNS), str(CODEBASE))
            else:
                result = render.run(sid, int(limit or 0), str(RUNS), str(CODEBASE))
        else:
            import deliver
            result = deliver.run(sid, str(RUNS), release_base(sid))
    except Exception as exc:
        result = {"ok": False, "error": str(exc)[:600], "verdict": "REJECT"}

    elapsed = max(0.0, time.time() - started_at)
    rate = float(os.environ.get("ACTIONS_USD_PER_MIN", "0") or 0)
    state["runs"] = int(state.get("runs", 0) or 0) + 1
    state["last_elapsed_s"] = round(elapsed, 1)
    state["total_usd"] = round(float(state.get("total_usd", 0.0) or 0.0) + (elapsed / 60.0) * rate, 4)
    state["busy"] = False
    state["current"] = ""
    summary = summarize(result, stage, sid)
    if isinstance(result, dict) and result.get("retry"):
        state["status"] = "attente"
        state["last"] = summary + "\nRelance /run " + stage + " après correction."
    elif isinstance(result, dict) and result.get("ok") and result.get("verdict") == "KEEP":
        state["status"] = "done"
        state["last"] = summary
        if stage in ("F01", "F03"):
            state["gate"] = "ouvert"
    else:
        state["status"] = "error"
        state["last"] = summary
    return state


def apply_action(args):
    state = load_state()
    action = args.action
    if action == "run":
        state = run_stage(state, args.stage.upper(), args.premise, args.language, args.sid, args.limit, args.frames, args.anchors, args.outdoor, args.maison)
    elif action == "langue":
        if args.language in LANGUAGES:
            state["language"] = args.language
            state["status"] = "done"
            state["last"] = "Langue : " + args.language
        else:
            state["status"] = "error"
            state["last"] = "Usage : /langue en | fr | de"
    elif action == "rule":
        state["premise"] = args.premise
        if args.language in LANGUAGES:
            state["language"] = args.language
            state["sid"] = sid_for(args.premise, args.language)
            state["story_id"] = state["sid"]
        state["status"] = "done"
        state["last"] = "Règle enregistrée. Lance /run F01."
    elif action == "gate":
        accepted = args.gate_choice == "oui"
        state["gate"] = "valide" if accepted else "ouvert"
        state["status"] = "done"
        state["last"] = "Gate " + ("validé." if accepted else "rejeté.")
        sid = args.sid or state.get("story_id") or state.get("sid") or ""
        if sid:
            try:
                import story
                gate = story.apply_gate(sid, accepted, str(RUNS / sid))
                state["last"] += "\n" + str(gate.get("jaw_drop_test", ""))
                state["last"] += "\nverdict : " + str(gate.get("verdict", ""))
            except Exception as exc:  # noqa: BLE001
                state["last"] += "\ngate non enregistré : " + str(exc)[:200]
    elif action == "recheck":
        sid = args.sid or state.get("story_id") or state.get("sid") or ""
        try:
            import story
            check = story.recheck(sid, str(RUNS / sid))
        except Exception as exc:  # noqa: BLE001
            check = {"ok": False, "error": str(exc)[:200], "verdict": "REJECT"}
        if check.get("ok"):
            state["status"] = "done" if check.get("verdict") == "KEEP" else "error"
            state["gate"] = "ouvert"
            state["last"] = summarize(check, "F01 recheck", sid)
        else:
            state["status"] = "error"
            state["last"] = "recheck — " + str(check.get("error", "échec"))
    elif action == "title":
        sid = args.sid or state.get("story_id") or state.get("sid") or ""
        try:
            import story
            choice = story.choose_title(sid, args.title, str(RUNS / sid))
        except Exception as exc:  # noqa: BLE001
            choice = {"ok": False, "error": str(exc)[:200], "verdict": "REJECT"}
        if choice.get("ok"):
            state["status"] = "done"
            state["last"] = "Titre " + str(choice.get("title_rank")) + " : " + str(choice.get("chosen_title"))
            state["title_rank"] = choice.get("title_rank")
            state["chosen_title"] = choice.get("chosen_title")
        else:
            state["status"] = "error"
            state["last"] = "/titre N — " + str(choice.get("error", "échec"))
    elif action == "abort":
        state["busy"] = False
        state["current"] = ""
        state["status"] = "error"
        state["last"] = "Job et retries arrêtés."
    elif action == "threshold":
        try:
            value = float(str(args.threshold).replace(",", "."))
        except (TypeError, ValueError):
            value = 1.0
        state["alert_threshold_usd"] = value
        state["status"] = "done"
        state["last"] = "Seuil fixé : {:.2f} $".format(value) if value > 0 else "Alertes budget désactivées."
    else:
        state["status"] = "error"
        state["last"] = "Action inconnue : " + str(action)
    return state


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--action", required=True)
    parser.add_argument("--stage", default="")
    parser.add_argument("--sid", default="")
    parser.add_argument("--premise", default="")
    parser.add_argument("--language", default="")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--gate-choice", default="")
    parser.add_argument("--threshold", default="")
    parser.add_argument("--title", default="")
    parser.add_argument("--frames", default="")
    parser.add_argument("--anchors", default="")
    parser.add_argument("--outdoor", action="store_true")
    parser.add_argument("--maison", action="store_true", help="plans de la maison")
    args = parser.parse_args()

    state = apply_action(args)
    save_state(state)
    telegram(state["status"].upper() + " — " + state["current"] + "\n" + state["last"])
    print(json.dumps(state, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
