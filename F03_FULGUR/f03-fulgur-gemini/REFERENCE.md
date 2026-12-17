# F03 Gemini — REFERENCE

## Entrée

`roblox.shots.v1` produit par `/align` : `size`, `fps`, `duration_s`, `shots[]` avec `t0`, `t1`, `set`, `camera`, `cast`, `face`, `props`, `sfx`, `caption`.

## Caméra

- `fit(box)` calcule la distance ; zone sûre = 6 % en haut et sur les côtés, bande de captions sous 66,5 %.
- Lentille 24-50 ; caméra jamais à moins de 0,4 d'un mesh ; pas d'angle identique deux plans de suite.
- Mouvement dans au moins deux tiers des plans.

## Look

`NoToneMapping`, pas d'ACES, bloom ≥ 1,15, matériaux mats, peau roughness ≈ 0,78, cheveux ≈ 0,68.

## Visages

Tête Roblox acceptée ; stickers mats avec `alphaTest`, exclus du GTAO ; taille ≈ 0,9×, centrée 0,04 sous le centre. Couche `talk / blink / look` sur le mot porteur.

## Ce que fait Modal ensuite

`/run F03` assemble le kit, rend les frames sur GPU, écrit `review_<sid>.json`, puis attend le gate storyboard avant F04.
