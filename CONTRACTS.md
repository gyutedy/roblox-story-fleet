# CONTRACTS — schémas des quatre livrables

Règles communes : `schema_version` obligatoire ; `null` et chaînes vides interdits dans les champs livrables ; les champs `fr_control` servent à la revue humaine et n'atteignent jamais les pixels ; les champs `en_us` sont les livrables. Un contrat non validé par le gardien bloque la frégate suivante.

## 1. `roblox.story.v1` — sortie de F01

```json
{
  "schema_version": "roblox.story.v1",
  "premise": "une phrase, le monde + la règle",
  "titles": [{ "rank": 1, "title": "...", "world": "...", "sets": ["street", "house"] }],
  "chosen_title": "...",
  "rule": "In this town, ... (moins de 10 mots)",
  "price_known_by_s": 10,
  "hero": { "trait": "faiblesse", "wins_because_of_it": true },
  "beats": [
    { "kind": "workaround_gag", "sentence": "...", "visual": "...", "bigger_than_previous": true }
  ],
  "twist": { "shown_not_told": true, "image": "...", "reason": "..." },
  "ending_question": "question pour les commentaires",
  "narration": [{ "speaker": "narrator", "text": "...", "fr_control": "..." }],
  "word_count": 180,
  "duration_target_s": 90,
  "loop_back_to_shot": 1,
  "jaw_drop_test": "humain, obligatoire avant gate",
  "gaps": [],
  "verdict": "KEEP | REJECT"
}
```

## 2. `roblox.voice.v1` — sortie de F02

```json
{
  "schema_version": "roblox.voice.v1",
  "language": "en | fr | de",
  "voice_id": "...",
  "pitch_multiplier": 1.35,
  "speed_multiplier": 1.25,
  "audio_url": "lien raw GitHub du run",
  "duration_s": 92.4,
  "words": [{ "text": "...", "start": 0.4, "end": 0.78, "confidence": 0.91 }],
  "silence_crosscheck": "ffmpeg silencedetect -38dB d=0.18",
  "mix_lufs": -14,
  "sfx_after_word": true,
  "gaps": [],
  "verdict": "KEEP | REJECT"
}
```

## 3. `roblox.shots.v1` — plan de rendu (F02 → F03)

```json
{
  "schema_version": "roblox.shots.v1",
  "size": [1080, 1920],
  "fps": 30,
  "duration_s": 92.9,
  "shots": [{
    "id": 1,
    "t0": 0.0,
    "t1": 2.3,
    "set": "street_400m",
    "camera": { "move": "pushIn", "yaw": -0.3, "pitch": -0.1, "lens": 35, "fit_box": "head" },
    "cast": ["hero", "neighbor"],
    "face": { "expression": "worried", "talk": true, "blink": true, "look": [0.02, 0] },
    "props": ["rule_sign"],
    "sfx": ["whoosh"],
    "caption": "In this town...",
    "scene": { "object": "street", "text": "", "action": "establish", "pose": "stand", "light": "day" },
    "w0": 0,
    "w1": 3
  }],
  "transitions": ["cut", "whip"],
  "caption_baseline": 0.71,
  "green": { "renderer": "three.js", "engine": "github_actions", "deterministic": true },
  "gaps": [],
  "verdict": "KEEP | REJECT"
}
```

Règles vérifiées par `ops/timeline.py` avant écriture : bornes contiguës (`t1[i] == t0[i+1]`, aucun chevauchement), `t0[0] == 0`, `t1[-1] == duration_s`, 18–30 plans/minute, aucun plan > 4,5 s ni < 0,8 s, bornes alignées sur la grille 30 fps, mouvement de caméra différent du plan précédent. `w0`/`w1` sont les index des mots couverts dans `voice.word[]` : F03 s'en sert pour afficher les captions en fenêtres de 3 mots avec le mot actif coloré.

## 4. `roblox.render.v1` — sortie de F04

```json
{
  "schema_version": "roblox.render.v1",
  "video_url": "lien Release GitHub",
  "duration_s": 92.9,
  "frames": 2787,
  "resolution": [1080, 1920],
  "fps": 30,
  "variants": ["9:16", "16:9"],
  "audio": "AAC -14 LUFS",
  "audio_duration_s": 92.4,
  "wide_resolution": [1920, 1080],
  "checks": {
    "captions_in_frame": true,
    "duration_verified": true,
    "audio_covered": true,
    "resolution_verified": true,
    "wide_verified": true,
    "categories": ["CLIP", "POSE", "FACE", "DETAIL", "CAMERA", "LIGHT", "CONTINUITY"],
    "every_frame_previewed": false,
    "sheets_opened": 0
  },
  "qa_score": 0,
  "qa_note": "assemblement vérifié (mesures), revue visuelle des planches non exécutée",
  "not_verified": ["revue visuelle des planches de 30 frames (agent)", "mouvement vu à vitesse réelle", "mix écouté par l'opérateur"],
  "last_good_version_kept": true,
  "gaps": [],
  "verdict": "KEEP | REJECT"
}
```

## Gardien (équivalent `MRM_CUSTOS.py`)

- `check-in` : schéma, clés requises, présence des fichiers, pas de `null`, pas de texte copié (anti 5 mots pour F01).
- `check-out` : durée/résolution lues, `gaps[]` documentés, verdict explicite.
- Sortie : `VICTORIA — validation OK` ou `VICTORIA FAIL` avec liste des motifs.
