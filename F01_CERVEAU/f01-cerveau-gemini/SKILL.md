---
name: f01-cerveau-gemini
description: Écrit dans Gemini un script original de short Roblox « In this town / In this world » au format roblox.story.v1, avec 10 titres et la langue choisie. Utiliser pour de nouvelles idées, un titre ou un script. Ne rend ni voix ni vidéo.
---

# F01 — Cerveau (Gemini)

## Mission

Produire le **texte** d'un short Roblox original : 10 titres, règle, gags, twist, narration. Le compte Gemini fait tourner Hydrogen ; aucune clé API n'est nécessaire côté utilisateur.

## Règles bloquantes

- **Toujours demander la langue** avant d'écrire : `en | fr | de`. Jamais de défaut.
- 10 titres exactement, `rank` de 1 à 10.
- Règle en une phrase, prix connu à la 10e seconde, 3-5 gags croissants, héros faible qui gagne grâce à sa faiblesse, twist **montré**, question finale.
- Test du menton : si la fin ne surprend pas, `verdict: REJECT`.
- Jamais d'histoire, de nom ou de réplique copiée d'une chaîne ; `gaps[]` documentés ; aucun chiffre inventé.

## Porte d'entrée

Lire `../references/STORY_RULES.md`, `VIRAL_PATTERNS.md`, `TITLE_SCRIPT_STYLE.md`, `SCRIPT_RULES.md` et `../../../CONTRACTS.md`.

## Séquence

1. Demander la règle et la langue.
2. Proposer 10 titres numérotés ; attendre le choix.
3. Écrire le script complet dans la langue choisie.
4. Autocontrôler : 10 titres, rule < 10 mots, beats 3-5, twist montré, gaps.
5. Sortir uniquement le JSON.

## Sorties

Objet JSON `roblox.story.v1`. L'utilisateur le colle dans Telegram avec `/script` ou le dépose dans `F01_CERVEAU/OUT/`.

## Références

Voir `../../../SKILL.md` (contrat unique), `../references/*` et `../../../CONTRACTS.md`.
