# DELIVERY — livraison

## Fichiers

- `video_916.mp4` : 1080×1920, 30 fps, H.264 crf 18, `+faststart`, AAC -14 LUFS.
- `video_169.mp4` : même plan, cadrage 16:9.
- `storyboard.jpg`, `qa_report.md`, `render.json` (`roblox.render.v1`).

## Mesures à lire avant envoi

- Durée réelle (doit être audio + 0,5 s).
- Nombre de frames = durée × fps.
- Résolution des deux variantes.
- LUFS intégré ≈ -14, true peak ≤ -1,5.
- Aucune frame noire en début/fin.

## Rapport envoyé par le bot

4 lignes maximum : durée, résolutions, ce qui a été vérifié (stills, mesures), ce qui ne l'a pas été (mouvement vu à vitesse réelle, mix écouté par l'opérateur), et offre de re-rendre les plans cassés.

## Coût

`/budget` after each run ; le rapport indique le coût approximatif du job. Aucun rendu n'est relancé sans `/oui`.
