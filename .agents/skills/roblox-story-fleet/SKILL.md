---
name: roblox-story-fleet
description: Fleet de production de shorts Roblox « In this town / In this world » pilotée depuis Telegram, exécutée sur GitHub Actions. Utiliser pour un script, une voix, un rendu ou un contrôle qualité Roblox. Ne rend jamais sur le PC.
---

# Roblox Story Fleet

## Porte d'entrée

Lire `BLUEPRINT.md`, `CODEX.md`, `RITES.md` et `CONTRACTS.md` à la racine du dépôt.

## Règles bloquantes

- PC = télécommande ; tout tourne sur GitHub Actions (`.github/workflows/fleet.yml`), bot Telegram en Cloudflare Worker `edge/worker.js`.
- Langue toujours demandée avant F01 : `en | fr | de`.
- Gates humains après F01 et avant F04 ; une seule frégate à la fois.
- Histoires originales ; jamais de contenu copié d'une chaîne.
- Contrats `schema_version` ; `gaps[]` ; aucun chiffre inventé.

## Frégates

F01 script, F02 voix et plan de plans, F03 rendu three.js, F04 QA et livraison.

## État

Fondation Telegram (Worker), F01 à F04 opérationnels ; moteur `roblox_kit_v7` avec `buildSuburb` restauré, rendu three.js/SwiftShader sur GitHub Actions.
