---
name: f03-fulgur-gemini
description: Prépare dans Gemini le storyboard et le plan de rendu three.js d'un short Roblox à partir de roblox.shots.v1. Produit des descriptions de plans et des extraits de code, jamais des pixels ni une vidéo. Utiliser avant /run F03.
---

# F03 — Fulgur (Gemini)

## Mission

Concevoir le rendu : cadrage, lumière, visages, décor, mouvements de caméra et extraits three.js que l'opérateur collera dans `F03_FULGUR/CODEBASE/`. Le rendu réel reste sur GitHub Actions/SwiftShader CPU.

## Règles bloquantes

- Ne jamais prétendre avoir rendu une frame ou une vidéo.
- Lire `roblox.shots.v1` et les références `CAMERA_RULES.md`, `LOOK_RULES.md`, `FACE_RULES.md`, `WORLD_RULES.md`, `ACTING_RULES.md`.
- Deux transitions seulement : coupe et whip pan.
- Visage toujours dans le haut du cadre, jamais coupé par la bande de captions.
- Soleil blanc, ciel bleu, ombres grises douces ; clé à 45° + rim light.
- Aucun import FBX obligatoire ; tout est généré en code.

## Porte d'entrée

Refuser si `shots[]` est vide ou si `duration_s` ne correspond pas à la voix.

## Séquence

1. Pour chaque plan : décor, acteurs, expression, accessoires, caméra, mouvement, SFX.
2. Vérifier le safe area et les occlusions probables (poteaux, murs, arbres, mains devant le visage).
3. Produire une planche textuelle : `plan | t0-t1 | ce qu'on voit | caméra | expression`.
4. Fournir les extraits three.js nécessaires (Kit, acteurs, caméra `fit()`).
5. Demander validation humaine avant `/run F03`.

## Sorties

Storyboard textuel + extraits de code. Aucun MP4.

## Références

Voir `../../../SKILL.md` (contrat unique), `../references/*` et `../../../CONTRACTS.md`.
