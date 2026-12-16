import json
import os
import re
import time
import urllib.error
import urllib.request

import modal

HERE = os.path.dirname(os.path.abspath(__file__))
REFERENCES = os.path.join(HERE, "..", "..", "F01_CERVEAU", "references")
CONTRACTS = os.path.join(HERE, "..", "..", "CONTRACTS.md")

app = modal.App("roblox-f01")
secret = modal.Secret.from_name("roblox-llm")
nim_secret = modal.Secret.from_name("roblox-nim")
volume = modal.Volume.from_name("roblox-stories", create_if_missing=True)

image = (
    modal.Image.debian_slim(python_version="3.12")
    .add_local_file(os.path.join(REFERENCES, "STORY_RULES.md"), "/root/STORY_RULES.md", copy=True)
    .add_local_file(os.path.join(REFERENCES, "VIRAL_PATTERNS.md"), "/root/VIRAL_PATTERNS.md", copy=True)
    .add_local_file(os.path.join(REFERENCES, "TITLE_SCRIPT_STYLE.md"), "/root/TITLE_SCRIPT_STYLE.md", copy=True)
    .add_local_file(os.path.join(REFERENCES, "SCRIPT_RULES.md"), "/root/SCRIPT_RULES.md", copy=True)
    .add_local_file(CONTRACTS, "/root/CONTRACTS.md", copy=True)
)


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


def five_word_check(narration):
    samples_path = "/root/SAMPLES.txt"
    if not os.path.isfile(samples_path):
        return []
    samples = read(samples_path)
    if "AUCUN_ECHANTILLON" in samples:
        return []
    sample_grams = set()
    for text in [samples]:
        words = re.findall(r"[a-z0-9']+", text.lower())
        for i in range(len(words) - 4):
            sample_grams.add(" ".join(words[i : i + 5]))
    hits = []
    for line in narration:
        text = line.get("text", "") if isinstance(line, dict) else str(line)
        words = re.findall(r"[a-z0-9']+", text.lower())
        for i in range(len(words) - 4):
            gram = " ".join(words[i : i + 5])
            if gram in sample_grams:
                hits.append(gram)
    return hits[:20]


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


@app.function(image=image, secrets=[secret, nim_secret], volumes={"/stories": volume}, timeout=600)
def f01_story(premise, language="", sid=""):
    if not premise:
        return {"ok": False, "error": "premise vide", "verdict": "REJECT"}
    if language not in ("en", "fr", "de"):
        return {"ok": False, "error": "langue requise : en | fr | de", "verdict": "REJECT"}
    if not sid:
        import hashlib
        sid = hashlib.sha1((premise + "|" + language).encode("utf-8")).hexdigest()[:12]

    rules = read("/root/STORY_RULES.md")
    viral = read("/root/VIRAL_PATTERNS.md")
    titles = read("/root/TITLE_SCRIPT_STYLE.md")
    checking = read("/root/SCRIPT_RULES.md")
    contracts = read("/root/CONTRACTS.md")

    prompt = (
        "Tu écris un short Roblox original. Respecte strictement les règles et le contrat JSON.\n\n"
        "REGLES\n" + rules + "\n\nHITS MESURES\n" + viral + "\n\nTITRES\n" + titles
        + "\n\nCONTROLE\n" + checking + "\n\nCONTRAT (roblox.story.v1)\n" + contracts
        + "\n\nPREMISE\n" + premise
        + "\nLANGUE OBLIGATOIRE\n" + {"en": "English", "fr": "French", "de": "German"}[language]
        + "\nÉcris toute la narration, les titres et les captions dans cette langue."
        + "\nLe champ titles doit contenir EXACTEMENT 10 objets, avec rank de 1 à 10. Aucun titre en moins."
        + "\n\nRéponds uniquement avec un objet JSON valide conforme à roblox.story.v1."
    )

    raw, nim_error, used_model = call_nim(prompt)
    used_provider = "nim" if raw else "gemini"
    if not raw:
        models = [
            m.strip()
            for m in os.environ.get("GEMINI_MODELS", "gemini-4-hydrogen,gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite").split(",")
            if m.strip()
        ]
        if not models:
            models = [os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")]
        body = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 1.0, "responseMimeType": "application/json"},
        }
        payload = json.dumps(body).encode("utf-8")
        data = None
        last_error = nim_error
        for model in models:
            url = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent"
            req = urllib.request.Request(
                url,
                payload,
                {"Content-Type": "application/json", "x-goog-api-key": os.environ.get("GEMINI_API_KEY", "")},
            )
            try:
                with urllib.request.urlopen(req, timeout=60) as resp:
                    data = json.load(resp)
                used_model = model
                break
            except urllib.error.HTTPError as exc:
                last_error = "HTTP " + str(exc.code) + " sur " + model + ": " + exc.read().decode("utf-8", errors="ignore")[:160]
                if exc.code in (429, 500, 503):
                    time.sleep(3)
                    continue
                return {"ok": False, "error": last_error, "verdict": "REJECT", "gaps": ["llm_unavailable"]}
            except Exception as exc:
                last_error = str(exc)[:300] + " sur " + model
                time.sleep(3)
                continue
        if data is None:
            return {"ok": False, "error": last_error or "llm indisponible", "verdict": "REJECT", "gaps": ["llm_unavailable"]}
        parts = ((data.get("candidates") or [{}])[0].get("content") or {}).get("parts", [])
        raw = "".join(p.get("text", "") for p in parts if p.get("text"))
    story = extract_json(raw)

    gaps = list(story.get("gaps") or [])
    hits = five_word_check(story.get("narration") or [])
    if hits:
        gaps.append("five_word_collisions:" + "|".join(hits))
    if not story.get("rule"):
        gaps.append("missing_rule")
    if not story.get("ending_question"):
        gaps.append("missing_ending_question")
    title_count = len(story.get("titles") or [])
    if title_count != 10:
        gaps.append("titles_count_" + str(title_count))
    story["schema_version"] = "roblox.story.v1"
    story["premise"] = premise
    story["language"] = language
    story["model"] = used_model
    story["provider"] = used_provider
    story["fallback_error"] = nim_error if used_provider == "gemini" else ""
    story["jaw_drop_test"] = "en attente de validation humaine"
    story["gaps"] = gaps
    story["checks"] = {"five_word": "skipped_no_samples"}
    story["verdict"] = "REJECT" if gaps else story.get("verdict", "KEEP")

    os.makedirs("/stories", exist_ok=True)
    path = "/stories/story_" + sid + ".json"
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(story, fh, ensure_ascii=False, indent=2)
    volume.commit()
    return {
        "ok": True,
        "id": sid,
        "title_count": len(story.get("titles") or []),
        "gaps": gaps,
        "verdict": story["verdict"],
        "url": "https://nickzabi90--roblox-files-api.us-east.modal.run/dl/story_" + sid + ".json",
    }
