import argparse
import hashlib
import json
import os
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REFERENCES = ROOT / "F01_CERVEAU" / "references"
FINGERPRINT = ROOT / "F01_CERVEAU" / "CODEBASE" / "samples_ngrams.json"

SENTENCE_SPLIT = re.compile(r"(?<=[.!?\u2026])[\u201d\"]?\s+")


def read(path):
    with open(path, "r", encoding="utf-8") as fh:
        return fh.read()


def extract_json(text):
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)
    match = re.search(r"\{.*\}", text, re.S)
    if not match:
        raise ValueError("réponse Gemini sans objet JSON")
    return json.loads(match.group(0))


def _sentences(text):
    text = str(text).replace("\u2019", "'").replace("\u2018", "'")
    return [part.strip() for part in SENTENCE_SPLIT.split(text) if re.search(r"[A-Za-z\u00c0-\u017f]", part)]


def _tokens(text):
    """Découpe en mots (lettres accentuées, chiffres, apostrophe, tiret)."""
    tokens, current = [], []
    for char in str(text).lower():
        if char.isalnum() or char in "'-":
            current.append(char)
        elif current:
            tokens.append("".join(current))
            current = []
    if current:
        tokens.append("".join(current))
    return tokens


def _grams(text, n=5):
    """Runs de n mots à l'intérieur d'une phrase (un run ne traverse pas un point)."""
    grams = []
    for sentence in _sentences(text):
        tokens = _tokens(sentence)
        grams += [" ".join(tokens[i:i + n]) for i in range(len(tokens) - n + 1)]
    return grams


def _gram_hash(gram):
    return hashlib.sha1(gram.encode("utf-8")).hexdigest()[:12]


def load_fingerprint():
    if not FINGERPRINT.is_file():
        return None
    with open(FINGERPRINT, "r", encoding="utf-8") as fh:
        return json.load(fh).get("hashes") or None


def five_word_check(narration):
    """Anti-recopiage : runs de 5 mots partagés avec les échantillons (empreintes seules).

    Retourne (hits, statut). Un run présent dans 2 échantillons ou plus est une phrase
    maison ("and there's only one rule") et reste autorisé.
    """
    table = load_fingerprint()
    if not table:
        return [], "fingerprint_absent"
    hits = []
    for line in narration:
        text = line.get("text", "") if isinstance(line, dict) else str(line)
        for gram in _grams(text):
            count = table.get(_gram_hash(gram))
            if count == 1:
                hits.append(gram)
    return hits[:20], "n=5 fingerprint"


MIN_WORDS = 100  # 40 s à 150 mots/minute : plancher réel du format (référence testée : 43 s)

BLOCKING_PREFIXES = (
    "missing_rule",
    "missing_ending_question",
    "titles_count_",
    "five_word_collisions",
    "five_word_fingerprint_absent",
    "hydrogen_unavailable",
    "narration_empty",
    "narration_too_short",
    "premise_vide",
)


def is_blocking(gap):
    """Un gap est bloquant seulement s'il rend le livrable inutilisable.

    Les manques déclarés par le modèle (accessoire absent, son introuvable) sont
    des informations de production : ils restent dans gaps[] sans condamner le script.
    """
    return str(gap).startswith(BLOCKING_PREFIXES)


def blocking_gaps(gaps):
    return [gap for gap in (gaps or []) if is_blocking(gap)]


def verdict_for(gaps):
    return "REJECT" if blocking_gaps(gaps) else "KEEP"


def narration_stats(story):
    lines = []
    for item in story.get("narration") or []:
        text = item.get("text", "") if isinstance(item, dict) else str(item)
        text = text.strip()
        if text:
            lines.append(text)
    sentences = 0
    for line in lines:
        sentences += max(1, len(_sentences(line)))
    words = sum(len(_tokens(line)) for line in lines)
    return {"lines": len(lines), "sentences": sentences, "words": words}


def evaluate(story):
    """Recalcule gaps, compteurs et verdict d'un story existant (sans régénérer)."""
    gaps = [gap for gap in (story.get("gaps") or []) if not str(gap).startswith(
        ("missing_rule", "missing_ending_question", "titles_count_", "five_word_",
         "narration_"))]
    hits, fingerprint_status = five_word_check(story.get("narration") or [])
    if hits:
        gaps.append("five_word_collisions:" + "|".join(hits))
    if fingerprint_status == "fingerprint_absent":
        gaps.append("five_word_fingerprint_absent")
    if not str(story.get("rule") or "").strip():
        gaps.append("missing_rule")
    if not str(story.get("ending_question") or "").strip():
        gaps.append("missing_ending_question")
    title_count = len(story.get("titles") or [])
    if title_count != 10:
        gaps.append("titles_count_" + str(title_count))

    stats = narration_stats(story)
    if stats["lines"] == 0:
        gaps.append("narration_empty")
    elif stats["sentences"] < 10:
        gaps.append("narration_too_short_" + str(stats["sentences"]) + "_sentences")
    if 0 < stats["words"] < MIN_WORDS:
        gaps.append("narration_too_short_" + str(stats["words"]) + "_words")

    story["word_count"] = stats["words"]
    story["duration_target_s"] = round(stats["words"] / 2.5, 1)
    story["checks"] = dict(story.get("checks") or {})
    story["checks"]["five_word"] = fingerprint_status + ": " + str(len(hits)) + " collision(s)"
    story["checks"]["titles"] = str(title_count) + "/10"
    story["checks"]["narration"] = "%d phrases / %d mots" % (stats["sentences"], stats["words"])
    story["gaps"] = gaps
    story["blocking_gaps"] = blocking_gaps(gaps)
    story["verdict"] = verdict_for(gaps)
    return story


def recheck(sid, out_dir=""):
    path = os.path.join(out_dir, "story_" + sid + ".json")
    if not os.path.isfile(path):
        return {"ok": False, "error": "story introuvable", "verdict": "REJECT"}
    with open(path, "r", encoding="utf-8") as fh:
        story = json.load(fh)
    story = evaluate(story)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(story, fh, ensure_ascii=False, indent=2)
    return {
        "ok": True,
        "id": sid,
        "word_count": story["word_count"],
        "duration_s": story["duration_target_s"],
        "gaps": story["gaps"],
        "blocking_gaps": story["blocking_gaps"],
        "verdict": story["verdict"],
    }


def choose_title(sid, index, out_dir=""):
    """Enregistre le titre choisi par l'humain (numéro 1 à 10)."""
    path = os.path.join(out_dir, "story_" + sid + ".json")
    if not os.path.isfile(path):
        return {"ok": False, "error": "story introuvable", "verdict": "REJECT"}
    story = json.load(open(path, "r", encoding="utf-8"))
    titles = story.get("titles") or []
    try:
        rank = int(index)
    except (TypeError, ValueError):
        return {"ok": False, "error": "numéro de titre invalide", "verdict": "REJECT"}
    if rank < 1 or rank > len(titles):
        return {"ok": False, "error": "titre hors liste (1-" + str(len(titles)) + ")", "verdict": "REJECT"}
    chosen = titles[rank - 1]
    story["chosen_title"] = chosen.get("title") if isinstance(chosen, dict) else str(chosen)
    story["title_rank"] = rank
    story["title_choice"] = "human"
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(story, fh, ensure_ascii=False, indent=2)
    return {"ok": True, "id": sid, "title_rank": rank, "chosen_title": story["chosen_title"], "verdict": "KEEP"}


def apply_gate(sid, accepted, out_dir=""):
    """Enregistre le passage du gate humain, dont le test du menton."""
    path = os.path.join(out_dir, "story_" + sid + ".json")
    if not os.path.isfile(path):
        return {"ok": False, "error": "story introuvable", "verdict": "REJECT"}
    story = json.load(open(path, "r", encoding="utf-8"))
    import datetime
    stamp = datetime.datetime.now(datetime.timezone.utc).isoformat()
    if accepted:
        story["jaw_drop_test"] = "validé par l'opérateur via /oui le " + stamp
        story["verdict"] = verdict_for(story.get("gaps") or [])
    else:
        story["jaw_drop_test"] = "rejeté par l'opérateur via /non le " + stamp
        story["verdict"] = "REJECT"
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(story, fh, ensure_ascii=False, indent=2)
    return {"ok": True, "id": sid, "jaw_drop_test": story["jaw_drop_test"], "verdict": story["verdict"]}


def interaction_text(data):
    """Extrait le texte d'une réponse /v1beta/interactions.

    Format 2026 : `steps[]` → step `type: model_output` → `content[]` → `text`.
    Les formats plus anciens (`output_text`, `candidates[].content.parts[]`) restent acceptés.
    Les steps `thought` sont ignorés.
    """
    if not isinstance(data, dict):
        return ""
    text = data.get("output_text") or ""
    if text:
        return text
    chunks = []
    for step in data.get("steps") or []:
        if not isinstance(step, dict):
            continue
        if step.get("type") in ("thought", "tool_use"):
            continue
        for part in step.get("content") or []:
            if isinstance(part, dict) and part.get("text"):
                chunks.append(part["text"])
    if chunks:
        return "".join(chunks)
    parts = ((data.get("candidates") or [{}])[0].get("content") or {}).get("parts", [])
    return "".join(p.get("text", "") for p in parts if isinstance(p, dict) and p.get("text"))


def call_hydrogen(prompt):
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        return None, "GEMINI_API_KEY absente", False
    model = os.environ.get("GEMINI_MODEL", "gemini-4-hydrogen")
    body = {"model": model, "input": prompt}
    req = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        json.dumps(body).encode("utf-8"),
        {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
            "Api-Revision": "2026-05-20",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            data = json.load(resp)
        text = interaction_text(data)
        if text:
            return text, "", False
        keys = ",".join(sorted(data.keys())) if isinstance(data, dict) else type(data).__name__
        return None, "réponse Hydrogen vide (clés reçues : " + keys + ")", True
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="ignore")[:200]
        return None, "HTTP " + str(exc.code) + ": " + detail, exc.code in (429, 500, 503)
    except Exception as exc:
        return None, str(exc)[:200], True


def call_nim(prompt):
    token = os.environ.get("NVIDIA_API_KEY", "").strip()
    if token.lower().startswith("bearer "):
        token = token[7:].strip()
    if not token:
        return None, "NVIDIA_API_KEY absente", ""
    models = [
        m.strip()
        for m in os.environ.get("NIM_MODELS", "moonshotai/kimi-k2-instruct,moonshotai/kimi-k2.5").split(",")
        if m.strip()
    ]
    base = {
        "messages": [
            {"role": "system", "content": "Tu écris des scénarios Roblox. Réponds uniquement avec un objet JSON valide."},
            {"role": "user", "content": prompt},
        ],
        "temperature": 1.0,
        "max_tokens": 4096,
        "stream": False,
    }
    last_error = ""
    for model in models:
        body = dict(base)
        body["model"] = model
        req = urllib.request.Request(
            "https://integrate.api.nvidia.com/v1/chat/completions",
            json.dumps(body).encode("utf-8"),
            {"Content-Type": "application/json", "Authorization": "Bearer " + token},
        )
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                data = json.load(resp)
            text = ((data.get("choices") or [{}])[0].get("message") or {}).get("content", "")
            if text:
                return text, "", model
            last_error = "réponse NIM vide sur " + model
        except urllib.error.HTTPError as exc:
            last_error = "HTTP " + str(exc.code) + " NIM " + model + ": " + exc.read().decode("utf-8", errors="ignore")[:160]
            if exc.code in (429, 500, 503):
                time.sleep(3)
                continue
        except Exception as exc:
            last_error = str(exc)[:200] + " sur " + model
            time.sleep(3)
    return None, last_error, ""


def run(premise, language="", sid="", out_dir="", raw_base=""):
    if not premise:
        return {"ok": False, "error": "premise vide", "verdict": "REJECT"}
    if language not in ("en", "fr", "de"):
        return {"ok": False, "error": "langue requise : en | fr | de", "verdict": "REJECT"}
    if not sid:
        sid = hashlib.sha1((premise + "|" + language).encode("utf-8")).hexdigest()[:12]

    rules = read(REFERENCES / "STORY_RULES.md")
    viral = read(REFERENCES / "VIRAL_PATTERNS.md")
    titles = read(REFERENCES / "TITLE_SCRIPT_STYLE.md")
    checking = read(REFERENCES / "SCRIPT_RULES.md")
    contracts = read(ROOT / "CONTRACTS.md")

    prompt = (
        "Tu écris un short Roblox original. Respecte strictement les règles et le contrat JSON.\n\n"
        "REGLES\n" + rules + "\n\nHITS MESURES\n" + viral + "\n\nTITRES\n" + titles
        + "\n\nCONTROLE\n" + checking + "\n\nCONTRAT (roblox.story.v1)\n" + contracts
        + "\n\nPREMISE\n" + premise
        + "\nLANGUE OBLIGATOIRE\n" + {"en": "English", "fr": "French", "de": "German"}[language]
        + "\nÉcris toute la narration, les titres et les captions dans cette langue."
        + "\nLe champ titles doit contenir EXACTEMENT 10 objets, avec rank de 1 à 10. Aucun titre en moins."
        + "\nLa narration doit contenir entre 12 et 20 phrases courtes, 150 à 200 mots au total"
        + " (un short de 60 à 90 secondes), une phrase = un plan, la règle dès la première phrase."
        + "\nNe mets dans gaps[] que des manques réels de production (accessoire, son, décor)."
        + "\n\nRéponds uniquement avec un objet JSON valide conforme à roblox.story.v1."
    )

    raw, hydrogen_error, retryable = call_hydrogen(prompt)
    if not raw:
        return {
            "ok": False,
            "error": hydrogen_error,
            "verdict": "REJECT",
            "gaps": ["hydrogen_unavailable"],
            "retry": retryable,
        }
    used_provider = "hydrogen"
    used_model = os.environ.get("GEMINI_MODEL", "gemini-4-hydrogen")
    story = extract_json(raw)

    story["schema_version"] = "roblox.story.v1"
    story["premise"] = premise
    story["language"] = language
    story["model"] = used_model
    story["provider"] = used_provider
    story["fallback_error"] = ""
    story["jaw_drop_test"] = "en attente de validation humaine (/oui ou /non)"
    story["title_choice"] = "model"
    story = evaluate(story)

    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, "story_" + sid + ".json")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(story, fh, ensure_ascii=False, indent=2)
    url = raw_base.rstrip("/") + "/runs/" + sid + "/story_" + sid + ".json" if raw_base else ""
    return {
        "ok": True,
        "id": sid,
        "title_count": len(story.get("titles") or []),
        "titles": [
            str(item.get("title")) if isinstance(item, dict) else str(item)
            for item in (story.get("titles") or [])[:10]
        ],
        "chosen_title": story.get("chosen_title", ""),
        "word_count": story["word_count"],
        "duration_s": story["duration_target_s"],
        "gaps": story["gaps"],
        "blocking_gaps": story["blocking_gaps"],
        "verdict": story["verdict"],
        "url": url,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--premise", required=True)
    parser.add_argument("--language", default="")
    parser.add_argument("--sid", default="")
    parser.add_argument("--out-dir", default="")
    parser.add_argument("--raw-base", default="")
    args = parser.parse_args()
    print(json.dumps(run(args.premise, args.language, args.sid, args.out_dir, args.raw_base), ensure_ascii=False))
