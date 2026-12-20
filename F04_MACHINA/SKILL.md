---
name: f04-machina
description: Assemble, contrôle et livre le short Roblox : captions mot par mot, mux audio, QA sur chaque frame, variantes 9:16 et 16:9, rapport et liens Release GitHub. Utiliser après validation du storyboard F03. Ne choisit pas l'histoire.
---

# F04 — Machina

## Mission

Livrer un MP4 vérifié et rejouable, plus son rapport de qualité et ses leçons pour la vidéo suivante.

## Règles bloquantes

- Chaque frame est prévisualisée au moins une fois en 360×640 ; planches de 30 frames numérotées.
- Un agent de contrôle ouvre **toutes** les planches, sans échantillonnage.
- Aucun verdict « parfait » from samples ; verdict = `KEEP` ou `REJECT` avec motif.
- Durée, résolution, frame count et LUFS lus avant livraison.
- Dernier bon jeton conservé ; les corrections ne remplacent jamais une version approuvée.

## Séquence

1. Reprendre les frames de F03 : les captions y sont déjà brûlées (fenêtre de 3 mots, mot actif coloré à 71 % de la hauteur, temps réels de `voice_<sid>.json`). F04 ne les rajoute pas : il vérifie que chaque plan en porte une (`checks.captions_in_frame`).
2. Vérifier l'honnêteté du run : `frames/30 + 0,5 >= durée audio`, sinon `REJECT` explicite (`frames insuffisantes`).
3. Muxer voix + SFX + musique (-14 LUFS), H.264 `+faststart`, AAC, 30 fps.
4. Fabriquer la variante 16:9 par **recadrage** (`crop=1080:608` calée à 30 % du haut, puis `scale=1920:1080`) ; vérifier les deux résolutions. Jamais d'étirement.
5. QA : timing et mesures automatiques ; la revue visuelle par catégories n'est pas automatisée, donc elle est déclarée dans `not_verified[]`, jamais présentée comme faite.
6. Écrire `roblox.render.v1` (`checks`, `not_verified`, `verdict`, `gaps`), puis `lessons.md`.
7. Envoyer les liens Release GitHub au bot ; le rapport indique ce qui a été vérifié et ce qui ne l'a pas été.

## Références

- `references/QA_RULES.md`
- `references/DELIVERY.md`
- `../../CONTRACTS.md` (`roblox.render.v1`)
