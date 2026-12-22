"""Auto-tests hors ligne de la flotte (aucun réseau, aucun ffmpeg, aucune clé).

Exécuté par GitHub Actions (`.github/workflows/deploy.yml`) et lançable à la main :

    python ops/selftest.py

Couvre les quatre garde-fous qui ont réellement cassé le pipeline :
timeline (chevauchements), anti-copie (5 mots), gate/titre (état), livraison honnête (frames vs audio).
"""
from __future__ import annotations

import json
import os
import sys
import tempfile
import types
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

FAILURES = []


def check(label, condition, detail=""):
    if condition:
        print("  OK   " + label)
    else:
        print("  FAIL " + label + (" — " + str(detail) if detail else ""))
        FAILURES.append(label)


def test_timeline():
    import timeline
    print("[timeline]")
    check("selftest interne", timeline._selftest() == 0)
    words = [{"text": "w", "start": i * 0.5, "end": i * 0.5 + 0.3, "confidence": 0.9} for i in range(90)]
    shots = timeline.build_shots(words, 45.5)
    problems = timeline.verify_shots(shots, 45.5)
    check("aucun problème de bornes", not problems, problems[:4])
    moves = {shot["camera"]["move"] for shot in shots}
    check("caméras variées", len(moves) >= 3, moves)
    check("pas deux fois le même mouvement", all(
        shots[i]["camera"]["move"] != shots[i - 1]["camera"]["move"] for i in range(1, len(shots))
    ))


def test_interaction_parser():
    import story
    print("[réponse Gemini /v1beta/interactions]")
    payload = {
        "id": "v1_x", "status": "completed", "object": "interaction",
        "steps": [
            {"signature": "abc", "type": "thought"},
            {"content": [{"text": '{"a":', "type": "text"}, {"text": " 1}", "type": "text"}],
             "type": "model_output"},
        ],
    }
    check("format 2026 (steps/model_output)", story.interaction_text(payload) == '{"a": 1}',
          story.interaction_text(payload))
    check("ancêtre output_text", story.interaction_text({"output_text": "x"}) == "x")
    check("ancêtre candidates", story.interaction_text(
        {"candidates": [{"content": {"parts": [{"text": "y"}]}}]}) == "y")
    check("thought ignoré", "signature" not in story.interaction_text(payload))
    check("réponse vide gérée", story.interaction_text({}) == "" and story.interaction_text(None) == "")


def test_copy_check():
    import story
    print("[anti-copie 5 mots]")
    gram = "the quick brown fox jumps"
    hashed = story._gram_hash(gram)
    original = story.load_fingerprint
    try:
        story.load_fingerprint = lambda: {hashed: 1}
        hits, status = story.five_word_check([{"text": "The quick brown fox jumps over."}])
        check("copie détectée", hits == [gram], hits)
        check("statut empreinte", status == "n=5 fingerprint", status)
        story.load_fingerprint = lambda: {hashed: 2}
        hits, _ = story.five_word_check([{"text": "The quick brown fox jumps over."}])
        check("phrase maison autorisée", hits == [], hits)
        story.load_fingerprint = lambda: None
        hits, status = story.five_word_check([{"text": "Peu importe."}])
        check("empreinte absente signalée", status == "fingerprint_absent" and not hits, status)
    finally:
        story.load_fingerprint = original
    check("empreintes embarquées", (story.FINGERPRINT.is_file() and len(story.load_fingerprint() or {}) > 500))


def test_gap_severity():
    import story
    print("[gravité des gaps]")
    good = {
        "rule": "In this town, the last awake person vanishes.",
        "ending_question": "Who will remember you?",
        "titles": [{"rank": i, "title": "T" + str(i)} for i in range(1, 11)],
        "narration": [{"text": "Sentence %d keeps the story moving forward all night long in this town." % i}
                      for i in range(1, 15)],
        "gaps": ["sandbag_prop", "lullaby_sound_effect"],
    }
    evaluated = story.evaluate(dict(good))
    check("manques de production non bloquants",
          evaluated["verdict"] == "KEEP" and not evaluated["blocking_gaps"], evaluated["blocking_gaps"])
    check("manques conservés dans gaps[]", "sandbag_prop" in evaluated["gaps"], evaluated["gaps"])
    check("comptage des mots recalculé", evaluated["word_count"] > 60, evaluated["word_count"])

    short = dict(good)
    short["narration"] = [{"text": "In this town, it happens."}]
    evaluated = story.evaluate(short)
    check("narration courte bloquante", evaluated["verdict"] == "REJECT"
          and any(g.startswith("narration_too_short") for g in evaluated["blocking_gaps"]), evaluated["blocking_gaps"])

    no_rule = dict(good); no_rule["rule"] = ""
    evaluated = story.evaluate(no_rule)
    check("règle manquante bloquante", "missing_rule" in evaluated["blocking_gaps"], evaluated["blocking_gaps"])

    nine = dict(good); nine["titles"] = nine["titles"][:9]
    evaluated = story.evaluate(nine)
    check("9 titres bloquant", any(g.startswith("titles_count_9") for g in evaluated["blocking_gaps"]),
          evaluated["blocking_gaps"])


def test_fleet_state():
    import fleet
    print("[état flotte : /titre, /oui, /non, /seuil]")
    tmp = Path(tempfile.mkdtemp())
    runs, state_path = fleet.RUNS, fleet.STATE_PATH
    fleet.RUNS, fleet.STATE_PATH = tmp, tmp / "state.json"
    sid = "selftest0001"
    (tmp / sid).mkdir(parents=True)
    story_doc = {
        "schema_version": "roblox.story.v1",
        "titles": [{"rank": i, "title": "Titre " + str(i)} for i in range(1, 11)],
        "chosen_title": "Titre 1",
        "gaps": [],
        "verdict": "KEEP",
        "jaw_drop_test": "en attente",
    }
    story_path = tmp / sid / ("story_" + sid + ".json")
    story_path.write_text(json.dumps(story_doc), encoding="utf-8")

    def args(**kw):
        base = dict(action="", stage="", sid=sid, premise="", language="", limit=0,
                    gate_choice="", threshold="", title="")
        base.update(kw)
        return types.SimpleNamespace(**base)

    try:
        state = fleet.load_state()
        state["story_id"] = sid
        fleet.save_state(state)

        state = fleet.apply_action(args(action="title", title="7"))
        check("/titre 7 enregistré", state["status"] == "done" and state.get("title_rank") == 7, state["last"])
        state = fleet.apply_action(args(action="title", title="99"))
        check("/titre hors liste rejeté", state["status"] == "error", state["last"])

        state = fleet.apply_action(args(action="gate", gate_choice="oui"))
        accepted = json.loads(story_path.read_text(encoding="utf-8"))
        check("/oui valide le gate", state["gate"] == "valide")
        check("/oui écrit le test du menton", "validé" in accepted["jaw_drop_test"], accepted["jaw_drop_test"])
        check("/oui ne bloque pas un script sans gaps", accepted["verdict"] == "KEEP", accepted["verdict"])

        state = fleet.apply_action(args(action="gate", gate_choice="non"))
        rejected = json.loads(story_path.read_text(encoding="utf-8"))
        check("/non rejette le script", state["gate"] == "ouvert" and rejected["verdict"] == "REJECT")
        check("/non conserve le motif", "rejeté" in rejected["jaw_drop_test"])

        state = fleet.apply_action(args(action="threshold", threshold="2,5"))
        check("/seuil accepte la virgule", state["alert_threshold_usd"] == 2.5, state["alert_threshold_usd"])
    finally:
        fleet.RUNS, fleet.STATE_PATH = runs, state_path


def test_probe_helpers():
    """Sonde F03 : tirage des plans + détection d'une frame unie (caméra dans un objet)."""
    import render
    print("[sonde de cadrage]")
    shots = [{"caption": "x"}] * 12
    check("sonde : 10 plans au hasard", len(render._probe_indexes(shots, "10")) == 10)
    check("sonde : liste explicite", render._probe_indexes(shots, "1,4,9") == [1, 4, 9])
    check("sonde : index hors bornes ignoré", render._probe_indexes(shots, "0,99") == [0])

    from PIL import Image, ImageDraw
    tmp = Path(tempfile.mkdtemp())
    flat = tmp / "flat.jpg"
    Image.new("RGB", (1080, 1920), (90, 60, 40)).save(flat)
    scene = tmp / "scene.jpg"
    image = Image.new("RGB", (1080, 1920), (150, 190, 230))
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 1100, 1080, 1920), fill=(70, 70, 75))
    draw.rectangle((100, 900, 400, 1200), fill=(180, 90, 60))
    image.save(scene)
    check("frame unie rejetée (< 6)", render._uniformity(str(flat)) < 6, render._uniformity(str(flat)))
    check("frame structurée acceptée", render._uniformity(str(scene)) > 20, render._uniformity(str(scene)))

    staged = render.staged_shots(str(Path(__file__).resolve().parent.parent / "F03_FULGUR" / "CODEBASE"))
    stages = [shot["stage"] for shot in staged["shots"]]
    check("ancres : 4 plans posés", stages == ["outdoor", "bedroom", "living", "bed"], stages)
    check("ancres : le lit couche l'acteur",
          [s["scene"]["pose"] for s in staged["shots"] if s["stage"] == "bed"] == ["lie"])
    check("ancres : chaque plan a une position", all(shot.get("anchor") for shot in staged["shots"]))


def test_frames_handoff():
    """F03 et F04 sont deux runs CI : les frames doivent passer par la Release."""
    import deliver, tarfile
    print("[passage des frames F03 -> F04]")
    tmp = Path(tempfile.mkdtemp())
    sid = "handoff0001"
    src = tmp / "src"
    src.mkdir()
    for index in range(5):
        (src / ("f_%04d.jpg" % index)).write_bytes(b"jpeg")
    rel = tmp / "release"
    rel.mkdir()
    archive = rel / ("frames_" + sid + ".tar.gz")
    with tarfile.open(archive, "w:gz") as tar:
        for index in range(5):
            tar.add(src / ("f_%04d.jpg" % index), arcname="f_%04d.jpg" % index)
        tar.add(src / "f_0000.jpg", arcname="../../etc/passwd")  # tentative de traversée

    restored = deliver._fetch_frames(str(tmp / sid), sid, rel.as_uri())
    check("archive extraite", len(restored) == 5, restored)
    check("chemin hors dossier refusé", not (tmp / "etc").exists())
    check("copie locale supprimée après usage", not (tmp / sid / ("frames_" + sid + ".tar.gz")).exists())
    missing = deliver._fetch_frames(str(tmp / "vide"), sid, (tmp / "rien").as_uri())
    check("archive absente = liste vide", missing == [], missing)


def test_deliver_guards():
    import deliver
    print("[livraison honnête]")
    tmp = Path(tempfile.mkdtemp())
    sid = "selftest0002"
    base = tmp / sid
    frames = base / "frames"
    frames.mkdir(parents=True)
    for index in range(150):
        (frames / ("f_%04d.jpg" % index)).write_bytes(b"")
    (base / ("voice_" + sid + ".wav")).write_bytes(b"")
    (base / ("review_" + sid + ".json")).write_text(
        json.dumps({"verdict": "KEEP", "frames": 150}), encoding="utf-8"
    )
    (base / ("shots_" + sid + ".json")).write_text(
        json.dumps({"shots": [{"id": 1, "caption": "In this town,"}, {"id": 2, "caption": "you forget"}]}),
        encoding="utf-8",
    )

    captured = []
    original_run, original_probe = deliver._run, deliver._probe
    try:
        deliver._run = lambda argv: captured.append(list(argv))
        deliver._probe = lambda path: {
            "streams": [{"width": 1080, "height": 1920}],
            "format": {"duration": 5.0},
        }
        # 1) frames insuffisantes pour 43 s de voix -> REJECT explicite
        deliver._audio_duration = lambda path: 43.1
        result = deliver.run(sid, str(tmp), "https://example.invalid/releases/" + sid)
        check("frames courtes rejetées", result["verdict"] == "REJECT" and "frames insuffisantes" in result["error"],
              result.get("error"))

        # 2) audio couvert -> KEEP, 16:9 recadré (jamais étiré)
        deliver._audio_duration = lambda path: 4.6
        deliver._probe = lambda path: {
            "streams": [{"width": 1920 if path.endswith("169_" + sid + ".mp4") else 1080,
                         "height": 1080 if path.endswith("169_" + sid + ".mp4") else 1920}],
            "format": {"duration": 5.0},
        }
        captured.clear()
        result = deliver.run(sid, str(tmp), "https://example.invalid/releases/" + sid)
        check("audio couvert -> KEEP", result["verdict"] == "KEEP", result.get("verdict"))
        wide = [argv for argv in captured if any("video_169_" in arg for arg in argv)]
        flat = " ".join(" ".join(argv) for argv in wide)
        check("16:9 recadré (crop)", "crop=" in flat, flat[:120])
        stretched = [
            arg for argv in wide for arg in argv
            if "scale=1920:1080" in arg and "crop=" not in arg
        ]
        check("16:9 jamais étiré (aucun scale sans crop)", not stretched, stretched[:1])
        check("largeur 16:9 vérifiée", result["checks"]["wide_verified"] is True)
        check("captions détectées", result["checks"]["captions_in_frame"] is True)
        check("revue visuelle déclarée non faite", result["checks"]["every_frame_previewed"] is False
              and len(result["not_verified"]) >= 2)
    finally:
        deliver._run, deliver._probe = original_run, original_probe


def test_proportions():
    """Le décor et les caméras doivent dériver de la taille de l'acteur (docs/PLAN_PROPORTIONS.md)."""
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    kit = open(os.path.join(root, "F03_FULGUR", "CODEBASE", "web", "kit.js"), encoding="utf-8").read()
    cam = open(os.path.join(root, "F03_FULGUR", "CODEBASE", "web", "camera.js"), encoding="utf-8").read()
    check("fonction prop() définie", "const prop = (n) => +(n * CHAR.height)" in kit)
    check("taille de l'acteur mesurée avec une plage de vraisemblance",
          "hgt > 2.0 && hgt < 6.0" in kit)
    check("lit dimensionné sur l'acteur (1,35 x taille)", "prop(1.35)" in kit)
    check("largeur du lit sur l'acteur (0,85)", "prop(0.85)" in kit)
    check("dessus du matelas à 0,25 x taille", "prop(0.25)" in kit)
    check("pièce dimensionnée sur l'acteur", "prop(4.4)" in kit and "prop(3.8)" in kit)
    check("pose allongée = demi-épaisseur du corps", "baseZ + prop(0.13)" in kit)
    check("la tête va sur l'oreiller", "BED.headY + CHAR.height" in kit)
    check("caméra debout à 2,7 tailles sur la diagonale", "prop(2.7) * 0.55" in kit and "prop(2.7) * 0.83" in kit)
    check("pièce debout en grand angle (15 mm)", ": 15," in kit)
    check("caméra couchée dans l'axe du lit", "planned[0].y + prop(1.70)" in kit)
    check("orbite de secours triée vers la distance nominale", "nearest" in cam and "ecart(a) - ecart(b)" in cam)
    check("plafond de distance sur l'orbite", "radius * 1.25" in cam)
    check("sonde : la tête sur l'oreiller est publiée", "headOnPillow" in kit)
    render = open(os.path.join(root, "ops", "render.py"), encoding="utf-8").read()
    check("verdict : distance de caméra mesurée", "dist_ratio" in render)
    check("verdict : la projection de tête avertit sans vetoter", "tete_hors_projection" in render)
    bloc_probe = render.split("def run_probe", 1)[-1].split("def ")[0]
    check("la sonde n'écrase pas les plans du film",
          "probe_shots_" in bloc_probe
          and 'sid, "shots_" + sid + ".json"), "w"' not in bloc_probe)
    bloc_run = render.split("def run(sid", 1)[-1].split("def ")[0]
    check("le rendu complet importe playwright lui-même", "from playwright.sync_api import sync_playwright" in bloc_run)
    check("verdict : oreiller contrôlé", "pillow_ok" in render)
    # les anciennes constantes codées en dur ne doivent plus traîner
    check("plus de pièce codée en dur (15 x 13 x 6,6)",
          "width: 15.0" not in kit and "depth: 13.0" not in kit)
    check("plus de lit codé en dur (3.2 x 2.2)", "BoxGeometry(3.2, 2.2" not in kit)


def main():
    print("== auto-tests Roblox Story Fleet ==")
    test_timeline()
    test_interaction_parser()
    test_copy_check()
    test_gap_severity()
    test_fleet_state()
    test_probe_helpers()
    test_frames_handoff()
    test_deliver_guards()
    test_proportions()
    if FAILURES:
        print("\nECHEC : " + str(len(FAILURES)) + " test(s) — " + ", ".join(FAILURES))
        return 1
    print("\nPASS — tous les garde-fous sont actifs")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
