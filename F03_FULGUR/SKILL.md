---
name: f03-fulgur
description: Rend sur GitHub Actions/SwiftShader (CPU) un plan de plans Roblox en three.js, avec caméra ajustée par boîte, visages Roblox + couche talk/blink/look, lumière et ville mesurées, planches de contrôle. Utiliser après F02. Ne choisit pas l'histoire.
---

# F03 — Fulgur

## Mission

Construire le monde et rendre les frames. Tout est géométrie et matériaux générés en code ; aucun générateur d'images, aucun Blender, aucun rendu local.

## Règles bloquantes

- Une frame = fonction pure de `t` ; graine par hash, jamais `Math.random()`.
- Visages Roblox acceptés (décision utilisateur) + couche code `talk / blink / look` sur le mot porteur.
- Caméra calculée par boîte (`fit()`), jamais positionnée à la main sauf urgence.
- Deux transitions seulement : coupe et whip pan.
- Aucun plan livré sans still regardé ; planche par lieu avant le rendu complet.
- Garder le dernier bon jeton ; ne jamais écraser une version approuvée.

## Séquence

1. Lire `roblox.shots.v1`, charger le kit (corps, tête, cheveux, expressions) puis le décor : `assets/brookhaven_rp.glb` normalisé à 120 unités de large, zones de `sets.json`. Si le GLB manque, `buildSuburb()` prend le relais et le rapport porte `decor: suburb_fallback`.
2. Construire le **kit partagé** une fois, puis poser les acteurs et accessoires plan par plan (les accessoires sont placés dans le décor, plus dans le vide).
3. Cadrage : `web/camera.js`. Si le plan porte `camera.keys` (`[u, loc, look, lens]`) la caméra suit ces clés ; sinon elle choisit sur une couronne de points de vue autour de la tête, en rejetant tout point de vue qui traverse un mesh du décor (raycast) ou qui sort la tête du cadre (marge 8 %).
4. **Sonde obligatoire avant tout rendu** : `--frames 10` (ou `/sonde 10`) rend 10 plans au hasard ; chaque frame est rejetée si elle est quasi unie (écart-type < 6), si la caméra est bloquée ou si la tête est hors cadre.
5. Rendre une still au milieu de chaque plan ; planche 8–12 frames, corrections en une passe.
6. Storyboard complet : une frame par plan avec caption ; envoyer au gate `/oui`.
7. Captions brûlées par le canvas F03 à partir des temps réels (`voice_<sid>.json` → `words[]`, index `w0`/`w1`) : fenêtre de 3 mots, mot actif en jaune, baseline 71 %.
8. Rendu complet sur GitHub Actions (Chromium/SwiftShader CPU), puis écrire `roblox.render.v1` partiel dans `runs/<sid>/` pour F04.

## Références

- `references/LOOK_RULES.md`
- `references/CAMERA_RULES.md`
- `references/FACE_RULES.md`
- `references/WORLD_RULES.md`
- `references/ACTING_RULES.md`
