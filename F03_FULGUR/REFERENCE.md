# F03 — REFERENCE

## Moteur

three.js + Chromium headless/SwiftShader sur GitHub Actions CPU (aucun GPU payant, flags `--use-angle=swiftshader --enable-unsafe-swiftshader`). `window.renderFrame(t)` → canvas → JPEG → ffmpeg `image2pipe`, H.264 crf 18, 30 fps.

Kit vendored dans `CODEBASE/kit/` : `three/` (rig, cheveux, look, lib, tête Roblox), `characters/` (visages et atlas), `setup.py`, `examples/` (timeline et décor de référence). Voir `kit/README.md` pour la provenance et les droits. Le kit stable `buildSuburb` est restauré ; le GLB Brookhaven reste en repo/inventaire pour plus tard. Ce kit remplace un moteur écrit from scratch ; le chaînon manquant reste le merge du design Gemini dans `shots_<sid>.json`.

## Rendu par parties

Comme `render-all.js` : découper en segments, ignorer les segments déjà présents, concaténer avec ré-encode, vérifier nombre de frames et durée après assemblage. Un plan cassé est re-rendu seul puis réinséré.

## Prévisualisation

360×640, planches de 30 frames numérotées (6×5). Un agent de contrôle ouvre **chaque** planche ; catégories CLIP, POSE, FACE, DETAIL, CAMERA, LIGHT, CONTINUITY.

## Déterminisme

Remettre chaque frame à zéro : acteurs et accessoires dans un groupe caché, poses réinitialisées, visages réinitialisés, décor réinitialisé ; active ensuite le plan courant.
