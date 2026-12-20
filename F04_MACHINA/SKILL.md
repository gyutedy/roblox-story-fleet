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

1. Reprendre les frames de F03, brûler les captions mot par mot (mot actif coloré, à 71–74 % de la hauteur).
2. Muxer voix + SFX + musique (-14 LUFS), H.264 `+faststart`, AAC, 30 fps.
3. Fabriquer la variante 16:9 depuis le même plan ; vérifier les deux résolutions.
4. QA : timing, score mesuré, revue visuelle par catégories ; corriger les plans cassés seulement, puis réassembler avec ré-encode.
5. Écrire `roblox.render.v1`, `verdict`, `gaps`, `qa_score`, ` lessons.md`.
6. Envoyer les liens Release GitHub au bot ; le rapport indique ce qui a été vérifié et ce qui ne l'a pas été.

## Références

- `references/QA_RULES.md`
- `references/DELIVERY.md`
- `../../CONTRACTS.md` (`roblox.render.v1`)
