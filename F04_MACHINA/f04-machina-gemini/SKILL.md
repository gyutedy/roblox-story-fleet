---
name: f04-machina-gemini
description: Prépare dans Gemini le contrôle qualité et le plan de livraison d'un short Roblox : captions, grille de vérification frame par frame, rapport QA. Ne muxe pas et ne rend pas la vidéo. Utiliser avant /run F04.
---

# F04 — Machina (Gemini)

## Mission

Produire les **textes de contrôle** : captions mot par mot, checklist QA, rapport de défauts, description de la livraison. Le mux, le QA réel et les MP4 restent sur GitHub Actions via `/run F04`.

## Règles bloquantes

- Ne jamais déclarer une vidéo « livrée » sans fichier lisible, durée et résolution vérifiées.
- Tout manque va dans `gaps[]`, jamais dans un zéro inventé.
- Captions : 3 mots, mot actif coloré, à ~71 % de la hauteur, hors du visage.
- QA sur **chaque** frame : catégories `CLIP`, `POSE`, `FACE`, `DETAIL`, `CAMERA`, `LIGHT`, `CONTINUITY`.
- Verdict `KEEP` ou `REJECT` avec motifs ; garder le dernier bon jeton.

## Porte d'entrée

Refuser si `review_<sid>.json` indique `renderer_engine_next_phase` : F03 n'a pas encore rendu.

## Séquence

1. Lire `roblox.voice.v1`, `roblox.shots.v1` et les captions.
2. Écrire la liste des captions avec timings.
3. Produire la grille QA attendue et les défauts à surveiller.
4. Rédiger le rapport de livraison attendu (durée, résolutions, vérifications, limites).
5. Demander `/run F04` pour l'exécution réelle.

## Sorties

`qa_report.md` + liste de captions + `roblox.render.v1` **prévu**. Aucun MP4.

## Références

Voir `../../../SKILL.md` (contrat unique), `../references/QA_RULES.md`, `../references/DELIVERY.md` et `../../../CONTRACTS.md`.
