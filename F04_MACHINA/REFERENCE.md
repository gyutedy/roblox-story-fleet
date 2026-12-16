# F04 — REFERENCE

## Sorties

`roblox.render.v1` dans `OUT/` ; MP4 9:16, MP4 16:9, planches et rapport sur Volume `roblox-media`.

## Outils

ffmpeg pour captions, mux, vérification ; `qa_score.py` (style mesuré) ; `verify_final.py` (durée, résolution, frames, LUFS).

## Apprentissage

Si `qa_score >= 85`, le bot le dit en premier et propose d'arrêter la boucle d'auto-amélioration. Sinon, `lessons.md` est mis à jour avec les défauts récurrents ; ils deviennent des règles dans les `references/` de F01/F03 à la vidéo suivante.
