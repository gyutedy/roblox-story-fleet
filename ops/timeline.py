"""Construction de la timeline des plans (roblox.shots.v1).

Règles verrouillées (voir F02_RESONANCE/references/VOICE_RULES.md) :
- aucun chevauchement : t1[i] == t0[i+1] ;
- premier t0 = 0, dernier t1 = duration_s ;
- cadence entre 18 et 30 plans par minute ;
- aucun plan plus long que MAX_SHOT_S, aucun plus court que MIN_SHOT_S ;
- bornes alignées sur la grille de frames (fps) pour un rendu déterministe.

Le module est pur (aucune dépendance) et testable : `python ops/timeline.py --selftest`.
"""
from __future__ import annotations

import json
import math
import sys

FPS = 30
SHOTS_PER_MIN_TARGET = 24.0
SHOTS_PER_MIN_MIN = 18.0
SHOTS_PER_MIN_MAX = 30.0
MAX_SHOT_S = 4.5
MIN_SHOT_S = 0.8
LEAD_IN_S = 0.05

MOVES = ("pushIn", "orbit", "pullOut", "craneUp", "whip", "pushIn", "craneDown", "orbit")
LENSES = (35, 40, 30, 45, 50, 35, 28, 40)


def snap(t_s: float, fps: int = FPS) -> float:
    """Aligne un temps sur la grille de frames."""
    return round(round(float(t_s) * fps) / float(fps), 3)


def target_shot_count(duration_s: float) -> int:
    """Nombre de plans visé : ~24/min, borné par la fourchette 18-30/min."""
    if duration_s <= 0:
        return 1
    minutes = duration_s / 60.0
    low = max(1, int(math.ceil(minutes * SHOTS_PER_MIN_MIN)))
    high = max(low, int(math.floor(minutes * SHOTS_PER_MIN_MAX)))
    wanted = int(round(minutes * SHOTS_PER_MIN_TARGET))
    return max(1, min(max(wanted, low), high))


def _word_times(words):
    return [float(w.get("start") or 0.0) for w in words], [float(w.get("end") or 0.0) for w in words]


def _split_indexes(words, count):
    """Découpe les mots en `count` groupes contigus, équilibrés en durée."""
    starts, ends = _word_times(words)
    total = max(1e-6, ends[-1] - starts[0])
    cuts = [0]
    target = 1
    for i in range(1, len(words)):
        while target < count and (starts[i] - starts[0]) / total >= target / count:
            cuts.append(i)
            target += 1
    cuts.append(len(words))
    # dédoublonne en gardant l'ordre
    clean = [cuts[0]]
    for value in cuts[1:]:
        if value > clean[-1]:
            clean.append(value)
    while len(clean) - 1 < count:  # pas assez de mots : on laisse tomber les plans en trop
        break
    return clean


def build_shots(words, duration_s, fps=FPS, camera_for=None, scene_for=None, caption_for=None):
    """Construit la liste des plans, sans chevauchement.

    words      : [{text, start, end, confidence}] triés, en secondes
    duration_s : durée audio + marge (0,5 s)
    camera_for : f(index, shot) -> objet camera (défaut : rotation déterministe)
    scene_for  : f(caption) -> objet scene (défaut : {})
    """
    if not words:
        return []
    duration = float(duration_s)
    count = min(target_shot_count(duration), max(1, len(words)))
    cuts = _split_indexes(words, count)

    # bornes candidates : début du premier mot du groupe, moins une petite avance
    bounds = [0.0]
    for index in cuts[1:-1]:
        bound = snap(max(0.0, float(words[index]["start"]) - LEAD_IN_S), fps)
        if bound - bounds[-1] < MIN_SHOT_S:
            continue
        bounds.append(bound)
    bounds.append(snap(duration, fps))

    # aucun plan plus long que MAX_SHOT_S : on coupe au milieu des plans trop longs
    refined = [bounds[0]]
    for nxt in bounds[1:]:
        prev = refined[-1]
        while nxt - prev > MAX_SHOT_S:
            prev = snap(prev + MAX_SHOT_S, fps)
            refined.append(prev)
        refined.append(nxt)
    bounds = refined

    # index de mots couverts par chaque plan
    spans = []
    cursor = 0
    for i in range(len(bounds) - 1):
        start_t, end_t = bounds[i], bounds[i + 1]
        begin = cursor
        while cursor < len(words) and float(words[cursor]["start"]) < end_t:
            cursor += 1
        if cursor <= begin:
            cursor = min(len(words), begin + 1)
        spans.append((begin, cursor))

    shots = []
    previous_scene = None
    for i in range(len(bounds) - 1):
        t0, t1 = bounds[i], bounds[i + 1]
        begin, end = spans[i]
        group = words[begin:end] or words[min(begin, len(words) - 1):][:1]
        caption = caption_for(group, i) if caption_for else " ".join(w["text"] for w in group)
        scene = scene_for(caption) if scene_for else {}
        # anti-scintillement : on garde le décor précédent si le plan est neutre
        if previous_scene is not None and scene.get("object") in (None, "none") and i > 0:
            scene = dict(previous_scene)
        previous_scene = scene
        camera = camera_for(i, shots[-1] if shots else None) if camera_for else default_camera(i)
        shots.append({
            "id": i + 1,
            "t0": round(t0, 3),
            "t1": round(t1, 3),
            "set": "street_400m",
            "camera": camera,
            "cast": ["narrator"],
            "face": {"expression": "neutral", "talk": True, "blink": True, "look": [0, 0]},
            "props": [],
            "sfx": [],
            "scene": scene,
            "caption": caption,
            "w0": begin,
            "w1": end,
        })
    return shots


def default_camera(index, previous=None):
    """Caméra variée et déterministe : jamais deux fois le même axe de suite."""
    move = MOVES[index % len(MOVES)]
    if previous and previous.get("camera", {}).get("move") == move:
        move = MOVES[(index + 1) % len(MOVES)]
    lens = LENSES[index % len(LENSES)]
    yaw = round(-0.30 + 0.22 * ((index * 7) % 5) + (0.0 if index % 2 else 0.12), 3)
    pitch = round(-0.08 + 0.05 * (index % 3), 3)
    return {"move": move, "yaw": yaw, "pitch": pitch, "lens": lens, "fit_box": "head"}


def verify_shots(shots, duration_s, fps=FPS):
    """Retourne la liste des problèmes de timeline (vide = conforme)."""
    problems = []
    if not shots:
        return ["aucun plan"]
    if abs(float(shots[0]["t0"])) > 1.0 / fps + 1e-6:
        problems.append("premier_t0_" + str(shots[0]["t0"]))
    if abs(float(shots[-1]["t1"]) - float(duration_s)) > 1.0 / fps + 1e-6:
        problems.append("dernier_t1_" + str(shots[-1]["t1"]) + "_attendu_" + str(round(float(duration_s), 3)))
    for i, shot in enumerate(shots):
        if shot["t1"] <= shot["t0"]:
            problems.append("plan_" + str(shot["id"]) + "_duree_nulle")
        if shot["t1"] - shot["t0"] > MAX_SHOT_S + 1e-6:
            problems.append("plan_" + str(shot["id"]) + "_trop_long_" + str(round(shot["t1"] - shot["t0"], 2)))
        if shot["t1"] - shot["t0"] < MIN_SHOT_S - 1e-6:
            problems.append("plan_" + str(shot["id"]) + "_trop_court_" + str(round(shot["t1"] - shot["t0"], 2)))
        if i:
            previous = shots[i - 1]
            delta = shot["t0"] - previous["t1"]
            if abs(delta) > 1.0 / fps + 1e-6:
                kind = "chevauchement" if delta < 0 else "trou"
                problems.append(kind + "_" + str(previous["id"]) + "_" + str(shot["id"]) + "_" + str(round(delta, 3)))
    per_minute = len(shots) / max(1e-6, float(duration_s) / 60.0)
    if per_minute < SHOTS_PER_MIN_MIN - 0.5 or per_minute > SHOTS_PER_MIN_MAX + 0.5:
        problems.append("cadence_" + str(round(per_minute, 1)) + "_plans_par_minute")
    return problems


def _selftest():
    """Vérifie la timeline sur trois profils de mots synthétiques."""
    import random

    ok = True
    for duration, words_count, label in ((43.1, 220, "voix 43 s"), (12.0, 60, "court 12 s"), (95.0, 480, "long 95 s")):
        random.Random(7).seed(7)
        step = duration / words_count
        words = []
        for i in range(words_count):
            start = round(i * step + 0.4, 3)
            length = step * 0.55
            words.append({"text": "w" + str(i), "start": start, "end": round(start + length, 3), "confidence": 0.9})
        total = duration + 0.5
        shots = build_shots(words, total)
        problems = verify_shots(shots, total)
        rate = len(shots) / (total / 60.0)
        print("[selftest] " + label + " : " + str(len(shots)) + " plans, " + str(round(rate, 1)) + "/min, "
              + ("OK" if not problems else "PROBLEMES " + ", ".join(problems[:6])))
        ok = ok and not problems
        for shot in shots:
            ok = ok and shot["w1"] > shot["w0"]
    # cas limite : 3 mots pour 8 s
    words = [
        {"text": "a", "start": 0.4, "end": 0.8, "confidence": 0.9},
        {"text": "b", "start": 0.9, "end": 1.4, "confidence": 0.9},
        {"text": "c", "start": 6.5, "end": 7.2, "confidence": 0.9},
    ]
    shots = build_shots(words, 8.5)
    problems = verify_shots(shots, 8.5)
    print("[selftest] cas limite 3 mots : " + str(len(shots)) + " plans, "
          + ("OK" if not problems else "PROBLEMES " + ", ".join(problems[:6])))
    ok = ok and not problems
    print("[selftest] " + ("PASS" if ok else "FAIL"))
    return 0 if ok else 1


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        raise SystemExit(_selftest())
    print(json.dumps({"module": "timeline", "fps": FPS, "target": SHOTS_PER_MIN_TARGET}, ensure_ascii=False))
