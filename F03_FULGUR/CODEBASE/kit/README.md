# Kit three.js — Roblox Town Shorts

Kit récupéré de `drive-download-20261212T101127Z-1-001.zip` → `roblox-town-shorts-skill (1).zip` → `project/roblox_shorts/`.

## Contenu

- `three/` : moteur three.js — `chars.js` (rig blocky), `hair.js`, `look.js` (matériaux/éclairage), `lib.js` (helpers), `studio.js`, `textures.js`, `index.html`, `server3.py` (aperçu local), `assets/roblox_head.json` (tête classique).
- `characters/` : `faces_from_docs.py` (visages classiques transformés en stickers) et `textures.py` (atlas hoodie/jeans).
- `setup.py` : génère les textures et télécharge les visages depuis les docs Roblox Creator Hub.
- `examples/` : `mom.js` (timeline complète), `suburb.js` (décor rue/maisons), `CHECK_BRIEF.md` (contrôle frame par frame).

## Droits

Décision utilisateur : les fichiers Roblox (visages classiques + tête-modèle) sont acceptés et utilisés, le risque de droits est assumé. Les histoires, voix et frames des chaînes YouTube ne sont pas copiées : `examples/` sert uniquement de référence technique.

## Usage prévu dans la flotte

Ce kit alimente **F03_FULGUR**. Il est piloté par `ops/render.py` sur GitHub Actions (Chromium/SwiftShader CPU). Le décor rendu est `examples/suburb.js` ; le GLB Brookhaven n'alimente qu'un inventaire (`ops/assets.py`). Les entrées restent `shots_<sid>.json` et `roblox.story.v1` ; le design Gemini (décor, caméra, acteurs, expressions) doit être fusionné dans `shots.json` avant le rendu.

Aucun job ne tourne sur le PC : `server3.py` et `index.html` ne servent qu'à un aperçu optionnel, jamais à la production.
