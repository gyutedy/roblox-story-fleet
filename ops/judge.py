"""Juge visuel : un modèle regarde une image de frames et REFUSE ce qui est faux.

Le juge ne place rien et ne mesure rien : il donne un avis binaire (juste / faux) avec une
raison en français. C'est un oracle indépendant du calcul géométrique — quand les deux sont
en désaccord, c'est la géométrie qui est considérée cassée (voir docs/PLAN_ANCRES_VISUEL.md).

Usage :
    python ops/judge.py --selfcheck                      # non-régression de l'oracle (1 appel)
    python ops/judge.py --image planche.jpg --cases 4    # avis sur une planche
"""

import base64
import json
import os
import sys
import urllib.error
import urllib.request

ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions"
# La famille 2.5 est fermée aux nouveaux comptes ; 3.5-flash-lite est le modèle vision gratuit.
MODELES = ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite")

# Le juge ne rend pas de verdict : il CONSTATE cinq faits, et c'est nous qui décidons.
# (un modèle à qui on demande « est-ce bon ? » répond oui ; à qui on demande des faits, il se mouille)
CONSIGNE = """Tu contrôles un dessin animé Roblox, image par image.
L'image est une planche de {n} vignettes verticales numérotées de gauche à droite : 1 à {n}.

Pour CHAQUE vignette, constate ces cinq faits, sans interpréter :
- pieds : voit-on les DEUX pieds/chaussures du personnage dans la vignette ?
- sol : voit-on la surface sur laquelle il devrait être posé (sol, trottoir, dalle, matelas) ?
- contact : les pieds touchent-ils cette surface, sans espace visible entre les deux ?
- face : voit-on son visage tourné vers la caméra (yeux et bouche visibles, pas la nuque) ?
- entier : la tête ET les pieds sont-ils entièrement dans la vignette (rien de coupé) ?
- oreiller : si le personnage est allongé, sa TÊTE repose-t-elle sur l'oreiller (et non au milieu
  du matelas) ? Mets true quand il n'est pas allongé.

Si le personnage est allongé (il dort), « pieds » et « entier » signifient : tout son corps est
dans la vignette, de la tête aux pieds, et on le voit posé sur le matelas.

Réponds STRICTEMENT ce JSON, sans texte autour, une entrée par vignette :
{{"cases": [{{"case": 1, "pieds": true, "sol": true, "contact": true, "face": true, "entier": true, "oreiller": true, "note": "6 mots maximum, en français"}}]}}
Si une vignette n'existe pas, mets-la à false et note "case inexistante".
"""

CONSIGNE_UNE = """Tu contrôles une image unique d'un dessin animé Roblox.
Pour cette image, constate ces faits, sans interpréter :
- pieds : voit-on les DEUX pieds/chaussures du personnage ?
- sol : voit-on la surface sur laquelle il devrait être posé (sol, trottoir, dalle, matelas) ?
- contact : les pieds touchent-ils cette surface, sans espace visible entre les deux ?
- face : voit-on son visage tourné vers la caméra (yeux et bouche, pas la nuque) ?
- entier : la tête ET les pieds sont-ils entièrement dans l'image ?
- oreiller : si le personnage est allongé, sa TÊTE repose-t-elle sur l'oreiller ? true sinon.

Réponds STRICTEMENT ce JSON, sans texte autour :
{"cases": [{"case": 1, "pieds": true, "sol": true, "contact": true, "face": true, "entier": true, "oreiller": true, "note": "6 mots maximum, en français"}]}
"""

FAITS = ("pieds", "sol", "contact", "face", "entier")
FAITS_ALLONGE = ("oreiller",)   # exigé seulement si le modèle dit que le personnage est allongé


def _ok(item, allonge=False, assis=False):
    """Verdict calculé ici, jamais par le modèle : tous les faits doivent être constatés.
    Couché, on n'exige pas le visage ; assis, on n'exige pas les pieds par terre."""
    retires = set()
    if allonge:
        retires.add("face")
    if assis:
        retires.add("contact")
    attendus = tuple(f for f in FAITS if f not in retires)
    if not all(item.get(f) is True for f in attendus):
        return False
    return all(item.get(f, True) is True for f in FAITS_ALLONGE)


MIME = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}


def _cle():
    return os.environ.get("GEMINI_API_KEY", "").strip()


def _post(model, parts, timeout):
    """Format 2026 : input = [{"type":"user_input","content":[{"type":"text"|"image", ...}]}]."""
    body = {
        "model": model,
        "input": [{"type": "user_input", "content": parts}],
        "generation_config": {"temperature": 0, "max_output_tokens": 900},
    }
    req = urllib.request.Request(
        ENDPOINT,
        json.dumps(body).encode("utf-8"),
        {"Content-Type": "application/json", "x-goog-api-key": _cle(),
         "Api-Revision": "2026-05-20"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def _texte(data):
    """steps[] → type model_output → content[] → text (les steps `thought` sont ignorés)."""
    chunks = []
    for step in (data.get("steps") or []) if isinstance(data, dict) else []:
        if not isinstance(step, dict) or step.get("type") in ("thought", "tool_use"):
            continue
        for part in step.get("content") or []:
            if isinstance(part, dict) and part.get("text"):
                chunks.append(part["text"])
    return "".join(chunks).strip()


def _json_de(texte):
    start = texte.find("{")
    end = texte.rfind("}")
    if start < 0 or end <= start:
        return None
    try:
        return json.loads(texte[start:end + 1])
    except json.JSONDecodeError:
        return None


def judge_images(paths, cases, consigne=None, timeout=120, allonges=()):
    """Envoie 1..n images avec une consigne et renvoie {"ok", "cases", "model", "error"}."""
    if not _cle():
        return {"ok": False, "cases": [], "model": "", "error": "GEMINI_API_KEY absente"}
    # une consigne fournie est utilisée telle quelle (elle contient du JSON, donc des accolades)
    texte_consigne = consigne if consigne else CONSIGNE.format(n=cases)
    parts = [{"type": "text", "text": texte_consigne}]
    for i, path in enumerate(paths, 1):
        ext = os.path.splitext(path)[1].lower()
        with open(path, "rb") as fh:
            parts.append({"type": "text", "text": "image %d :" % i})
            parts.append({"type": "image", "mime_type": MIME.get(ext, "image/jpeg"),
                          "data": base64.b64encode(fh.read()).decode("ascii")})
    nom = os.environ.get("GEMINI_MODEL", "").strip()
    modeles = ([nom] if nom else []) + [m for m in MODELES if m != nom]
    dernier = ""
    for model in modeles:
        try:
            data = _post(model, parts, timeout)
        except urllib.error.HTTPError as exc:
            dernier = "HTTP %s (%s)" % (exc.code, model)
            continue
        except Exception as exc:  # noqa: BLE001
            dernier = "%s (%s)" % (str(exc)[:120], model)
            continue
        doc = _json_de(_texte(data))
        if not doc or not isinstance(doc.get("cases"), list):
            dernier = "réponse illisible (%s)" % model
            continue
        out = []
        for item in doc["cases"]:
            if not isinstance(item, dict):
                continue
            constat = {f: item.get(f) is True for f in FAITS + FAITS_ALLONGE}
            numero = int(item.get("case") or 0)
            out.append(dict(
                case=numero,
                ok=_ok(constat, allonge=numero in set(allonges or ()),
                       assis=numero in set(assis or ())),
                reason=str(item.get("note") or "")[:120],
                facts=constat,
            ))
        if out:
            return {"ok": True, "cases": out, "model": model, "error": ""}
        dernier = "aucune case exploitée (%s)" % model
    return {"ok": False, "cases": [], "model": "", "error": dernier}


def panel(sheet_path, cases, consigne=None, allonges=()):
    """Verdicts par vignette, indexés 1..n. Valeur par défaut : refusé (jamais validé sans avis)."""
    rep = judge_images([sheet_path], cases, consigne, allonges=allonges)
    par_case = {c["case"]: c for c in rep.get("cases", [])}
    for i in range(1, cases + 1):
        par_case.setdefault(i, {"case": i, "ok": False, "reason": "avis manquant du juge",
                                "facts": {f: False for f in FAITS}})
    return {"ok": rep["ok"], "model": rep.get("model", ""), "error": rep.get("error", ""),
            "cases": [par_case[i] for i in range(1, cases + 1)]}


def one(path, allonge=False, assis=False, consigne=None):
    """Juge UNE image : plus de numérotation de planche, donc plus de « case inexistante »."""
    texte = consigne or CONSIGNE_UNE
    rep = judge_images([path], 1, texte, allonges=(1,) if allonge else (),
                       assis=(1,) if assis else ())
    if not rep.get("ok") or not rep.get("cases"):
        return {"ok": False, "reason": rep.get("error") or "avis manquant",
                "facts": {f: False for f in FAITS + FAITS_ALLONGE}}
    return rep["cases"][0]


def selfcheck():
    """Non-régression : sur la planche d'avant correctif, le juge DOIT refuser 1 (flotte) et 4 (par terre)."""
    ici = os.path.dirname(os.path.abspath(__file__))
    fixture = os.path.join(ici, "fixtures", "planche_defauts.jpg")
    if not os.path.isfile(fixture):
        print("SKIP — fixture absente : " + fixture)
        return 2
    rep = panel(fixture, 12)
    if not rep["ok"]:
        print("ÉCHEC — juge injoignable : " + rep["error"])
        return 1
    vus = {c["case"]: c for c in rep["cases"]}
    for case in rep["cases"]:
        print("  case %2d  %-5s  %-38s %s" % (
            case["case"], "OK" if case["ok"] else "FAUX",
            "".join(k[0] + ("+" if v else "-") for k, v in case["facts"].items()),
            case["reason"]))
    # Faits vérifiables à l'œil sur cette planche de référence (run « de dos », avant correctif) :
    #  - cases 2, 4, 5, 6, 10 : torse coupé, jambes hors cadre  -> entier = false
    #  - cases 8 et 9 : absentes de la planche                 -> tout à false
    #  - toutes : le personnage est filmé de dos               -> face = false
    #  - toutes celles où pieds et sol sont vus : les pieds touchent -> contact = true
    coupees = [c["case"] for c in rep["cases"] if c["facts"].get("entier") is False]
    acceptes = [c["case"] for c in rep["cases"] if c["ok"]]
    # Les cases 2, 4, 5, 6 et 10 de la planche de référence sont des torses (jambes hors cadre) :
    # au moins 4 doivent être vues comme coupées. Et il existe des corps entiers debout : au moins
    # une vignette doit être acceptée. Les deux côtés, sinon l'oracle ne vaut rien.
    echecs = []
    if len([c for c in coupees if c in (2, 4, 5, 6, 10)]) < 4:
        echecs.append("complaisant : torses coupés non détectés (vu %s)" % sorted(coupees))
    if not acceptes:
        echecs.append("aveugle : aucune vignette acceptée alors que des corps entiers sont visibles")
    if echecs:
        for e in echecs:
            print("ÉCHEC — " + e)
        return 1
    print("PASS — oracle à deux côtés : coupées %s / acceptées %s" % (sorted(coupees), acceptes))
    return 0


def main(argv):
    if "--selfcheck" in argv:
        return selfcheck()
    if "--image" in argv:
        path = argv[argv.index("--image") + 1]
        cases = int(argv[argv.index("--cases") + 1]) if "--cases" in argv else 4
        rep = panel(path, cases)
        print(json.dumps(rep, ensure_ascii=False, indent=2))
        return 0 if rep["ok"] else 1
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
