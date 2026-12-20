# Roblox Story Fleet

Fleet de production de shorts Roblox « In this town / In this world » pilotée depuis Telegram, exécutée dans Modal. Le PC ne fait aucun travail de rendu.

## Dépôt

`https://github.com/gyutedy/roblox-story-fleet` — public, source de vérité du projet.

## Pipeline

- `F00_MASTER_OF_WATCH` : bot Telegram webhook, gates, retry, budget.
- `F01_CERVEAU` : script original (Hydrogen) et validation.
- `F02_RESONANCE` : voix, alignement Whisper, scènes.
- `F03_FULGUR` : rendu three.js sur Modal ; décors Brookhaven + acteurs du kit.
- `F04_MACHINA` : assemblage MP4 9:16/16:9, captions, QA.
- `roblox-assets` : inventaire des décors (`sets.json`) à partir du GLB.

## Assets

Le décor `brookhaven_rp.glb` est fourni dans `F03_FULGUR/CODEBASE/assets/brookhaven_rp.glb` (Release `v1` créée, upload de l'asset en attente côté réseau GitHub). Il est basé sur « Brookhaven_RP » (https://sketchfab.com/3d-models/brookhaven-rp-7bb93145f32c4d60a6d5a5c457ceccae) par austinmead06182012 (https://sketchfab.com/austinmead06182012), sous licence CC-BY-4.0. Utilisation commerciale autorisée avec crédit.

Les avatars, visages, cheveux et vêtements viennent du kit `F03_FULGUR/CODEBASE/kit/`.

## Déploiement

GitHub Actions redéploie automatiquement les apps Modal sur push `main` avec les secrets `MODAL_TOKEN_ID` et `MODAL_TOKEN_SECRET`. Les jobs lourds tournent sur Modal, jamais sur le PC.

## Commandes Telegram

`/start`, `/aide`, `/langue en|fr|de`, `/run F01 <règle>`, `/run F02`, `/run F03`, `/run F04`, `/gate`, `/oui`, `/non`, `/statut`, `/budget`, `/seuil N`, `/abort`.
