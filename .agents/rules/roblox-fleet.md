---
trigger: model_decision
description: Workflow complet de production d'un short Roblox « In this town » — frégates F01 à F04, commandes Telegram, contrats JSON et règles de style. À utiliser quand une tâche concerne un script, une voix, un rendu ou un contrôle qualité Roblox.
---

# Roblox Story Fleet

Lire la racine `BLUEPRINT.md`, `CODEX.md`, `RITES.md`, `CONTRACTS.md`, puis le dossier de la frégate concernée.

## Séquence

1. F01_CERVEAU : demander la langue (`en|fr|de`), puis générer 10 titres et un script original conforme à `roblox.story.v1`.
2. Gate humain : lire le script et ses `gaps[]`, puis `/oui` ou `/non`.
3. F02_RESONANCE : voix dans la langue choisie, pitch ×1,35 / vitesse ×1,25, suppression des silences, ré-alignement des mots, `roblox.voice.v1` + `roblox.shots.v1`.
4. F03_FULGUR : storyboard, puis rendu three.js sur GitHub Actions/SwiftShader CPU (sans GPU payant).
5. F04_MACHINA : captions, QA sur chaque frame, livraison 9:16 et 16:9.

## Règles de story

Règle en une phrase dans les 3-4 premières secondes, prix connu à la 10e seconde, 3-5 gags croissants, héros faible qui gagne grâce à sa faiblesse, twist **montré**, question finale. Test du menton : si la fin ne surprend pas, `REJECT`.

## Interdits

Aucun rendu sur le PC, aucune langue devinée, aucun script copié, aucun secret dans les fichiers.
