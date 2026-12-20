# Roblox Story Fleet

Fleet de production de shorts Roblox « In this town / In this world » pilotée depuis Telegram, exécutée sur GitHub Actions. Le PC ne fait aucun travail de rendu.

**Modal est abandonné** (plus de crédits gratuits, 20/12/2026). L'exécution est GitHub Actions (`ops/` + `.github/workflows/fleet.yml`) et le bot est un Cloudflare Worker (`edge/`). L'ancien code Modal est archivé dans `archive/modal/` et n'est plus importé.

## Dépôt

`https://github.com/gyutedy/roblox-story-fleet` — public, source de vérité du projet.

## Vérifier sans rien déployer

```bash
python ops/selftest.py            # timeline, anti-copie 5 mots, gate/titre, garde-fous de livraison
python ops/timeline.py --selftest # bornes des plans (aucun chevauchement, 18-30 plans/min)
python ops/assets.py              # régénère sets.json depuis le GLB, sans Modal
node --check edge/worker.js
```

## Pipeline

- `F00_MASTER_OF_WATCH` : bot Telegram hébergé sur un Cloudflare Worker gratuit, gates, attente, budget.
- `F01_CERVEAU` : script original (Hydrogen) et validation.
- `F02_RESONANCE` : voix, alignement Whisper, scènes.
- `F03_FULGUR` : rendu three.js sur GitHub Actions ; **décor Brookhaven** (GLB + zones) avec `suburb.js` en secours, caméra vérifiée par raycast, captions synchronisées mot à mot.
- `F04_MACHINA` : assemblage MP4 9:16 + 16:9 recadré, vérifications honnêtes (refus si les frames ne couvrent pas la voix).
- `ops/assets.py` : inventaire des décors (`sets.json`) à partir du GLB, sans service distant.

## Assets

Le décor `brookhaven_rp.glb` est fourni dans `F03_FULGUR/CODEBASE/assets/brookhaven_rp.glb` (Release `v1` créée, upload de l'asset en attente côté réseau GitHub). Il est basé sur « Brookhaven_RP » (https://sketchfab.com/3d-models/brookhaven-rp-7bb93145f32c4d60a6d5a5c457ceccae) par austinmead06182012 (https://sketchfab.com/austinmead06182012), sous licence CC-BY-4.0. Utilisation commerciale autorisée avec crédit.

Les avatars, visages, cheveux et vêtements viennent du kit `F03_FULGUR/CODEBASE/kit/`.

## Déploiement

- `.github/workflows/fleet.yml` exécute F01–F04 sur push `workflow_dispatch`, puis commit `runs/state.json`, les contrats JSON et publie les MP4/planches dans une Release `<sid>`.
- `.github/workflows/deploy-edge.yml` déploie le Worker Cloudflare depuis `edge/`.
- Aucun job lourd ne tourne sur le PC. GitHub Actions est gratuit sur repo public ; Cloudflare Workers est gratuit jusqu'à 100 000 requêtes/jour.

Secrets GitHub requis : `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USER_ID`, `GEMINI_API_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `FLEET_DISPATCH_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `REGISTER_SECRET`, `EDGE_URL`. Aucune clé NVIDIA requise.

## Commandes Telegram

`/aide`, `/langue en|fr|de`, `/run F01 <règle>`, `/titre N`, `/run F02`, `/run F03`, `/run F04`, `/gate`, `/oui`, `/non`, `/statut`, `/budget`, `/seuil N`, `/abort`.

Cycle : `/langue en` → `/run F01 In this town, ...` → (les 10 titres arrivent dans le chat) → `/titre 3` → `/gate` → `/oui` → `/run F02` → `/run F03` → `/oui` → `/run F04`.

## Ce que les garde-fous garantissent

| Garde-fou | Où |
|---|---|
| Plans contigus, 18–30/min, aucun plan > 4,5 s | `ops/timeline.py` |
| Pitch voix ×1,35 réel (et non ×2,48) | `ops/voice.py` (`ASETRATE = SR * PITCH`) |
| Anti-recopiage 5 mots (empreintes seules, aucun texte d'exemple dans le repo) | `ops/story.py` + `F01_CERVEAU/CODEBASE/samples_ngrams.json` |
| Titre choisi par l'humain + test du menton horodaté | `/titre N`, `/oui`, `ops/story.py` |
| Pas de MP4 déclaré KEEP s'il ne couvre pas la voix | `ops/deliver.py` |
| 16:9 recadré, jamais étiré | `ops/deliver.py` (`crop` puis `scale`) |
| Caméra qui ne rentre dans rien | `web/camera.js` (raycast + marge de cadre) |
| Sonde : 10 plans au hasard avant toute vidéo | `/sonde 10` ou `ops/render.py --frames 10` |
| Ce qui n'a pas été vérifié est écrit noir sur blanc | `render.checks`, `not_verified[]` |
