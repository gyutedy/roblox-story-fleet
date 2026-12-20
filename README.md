# Roblox Story Fleet

Fleet de production de shorts Roblox « In this town / In this world » pilotée depuis Telegram, exécutée sur GitHub Actions. Le PC ne fait aucun travail de rendu.

## Dépôt

`https://github.com/gyutedy/roblox-story-fleet` — public, source de vérité du projet.

## Pipeline

- `F00_MASTER_OF_WATCH` : bot Telegram hébergé sur un Cloudflare Worker gratuit, gates, attente, budget.
- `F01_CERVEAU` : script original (Hydrogen) et validation.
- `F02_RESONANCE` : voix, alignement Whisper, scènes.
- `F03_FULGUR` : rendu three.js sur GitHub Actions ; décors Brookhaven + acteurs du kit.
- `F04_MACHINA` : assemblage MP4 9:16/16:9, captions, QA.
- `roblox-assets` : inventaire des décors (`sets.json`) à partir du GLB.

## Assets

Le décor `brookhaven_rp.glb` est fourni dans `F03_FULGUR/CODEBASE/assets/brookhaven_rp.glb` (Release `v1` créée, upload de l'asset en attente côté réseau GitHub). Il est basé sur « Brookhaven_RP » (https://sketchfab.com/3d-models/brookhaven-rp-7bb93145f32c4d60a6d5a5c457ceccae) par austinmead06182012 (https://sketchfab.com/austinmead06182012), sous licence CC-BY-4.0. Utilisation commerciale autorisée avec crédit.

Les avatars, visages, cheveux et vêtements viennent du kit `F03_FULGUR/CODEBASE/kit/`.

## Déploiement

- `.github/workflows/fleet.yml` exécute F01–F04 sur push `workflow_dispatch`, puis commit `runs/state.json`, les contrats JSON et publie les MP4/planches dans une Release `<sid>`.
- `.github/workflows/deploy-edge.yml` déploie le Worker Cloudflare depuis `edge/`.
- Aucun job lourd ne tourne sur le PC. GitHub Actions est gratuit sur repo public ; Cloudflare Workers est gratuit jusqu'à 100 000 requêtes/jour.

Secrets GitHub requis : `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USER_ID`, `GEMINI_API_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `GITHUB_DISPATCH_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `REGISTER_SECRET`, `EDGE_URL`. Aucune clé NVIDIA requise.

## Commandes Telegram

`/start`, `/aide`, `/langue en|fr|de`, `/run F01 <règle>`, `/run F02`, `/run F03`, `/run F04`, `/gate`, `/oui`, `/non`, `/statut`, `/budget`, `/seuil N`, `/abort`.
