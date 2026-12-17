# F04 Gemini — REFERENCE

## Entrées

`roblox.voice.v1`, `roblox.shots.v1`, `review_<sid>.json`, captions.

## Contrat de sortie prévu

`roblox.render.v1` : `video_url`, `duration_s`, `frames`, `resolution`, `fps`, `variants: ["9:16","16:9"]`, `audio: AAC -14 LUFS`, `checks`, `qa_score`, `last_good_version_kept`, `gaps[]`, `verdict`.

## QA

Planches de 30 frames numérotées (6×5), agent qui ouvre chaque planche, corrections par plage de frames et catégorie, re-prévisualisation jusqu'à approbation.

## Livraison

MP4 1080×1920 30 fps H.264 `+faststart` + AAC -14 LUFS, variante 16:9, liens Volume `roblox-media`, rapport en 4 lignes : durée, résolutions, vérifié, non vérifié.

## État actuel

F04 Modal est un contrat : sans moteur F03 réel, `render_<sid>.json` reste `REJECT` avec `render_engine_next_phase`.
