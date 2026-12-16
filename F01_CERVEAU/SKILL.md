---
name: f01-cerveau
description: Génère à l'infini des scripts originaux de shorts Roblox « In this town / In this world » : 10 titres, choix humain, script vérifié, gate. Utiliser quand on veut de nouvelles idées, un nouveau titre ou un nouveau script. Ne rend jamais de vidéo.
---

# F01 — Cerveau

## Mission

Produire un script original et *faces à l'humain* à partir d'une nouvelle règle. C'est la seule frégate qui décide de l'histoire. Elle ne touche ni à la voix ni aux pixels.

## Règles bloquantes

- S'inspirer du format, **jamais** recopier une histoire, un nom, une voix ou une frame d'une chaîne.
- Le détecteur anti-5-mots doit passer : aucune suite de 5 mots identique aux échantillons de référence.
- Tout manque va dans `gaps[]` ; aucun chiffre ni date inventés.
- Test du menton obligatoire : si la fin ne surprend pas l'opérateur, le script est `REJECT`.
- Gate `/oui` obligatoire avant F02.

## Séquence

1. Lire les références (`STORY_RULES`, `VIRAL_PATTERNS`, `TITLE_SCRIPT_STYLE`, `SCRIPT_RULES`).
2. Proposer **10 titres numérotés** : titre, monde en une phrase, trait du narrateur, décors réutilisables. Aucun ne reprend un monde/nom d'échantillon.
3. Attendre le choix humain (ou « mélange deux titres », ou « j'apporte ma règle »).
4. Écrire le script : règle dès la première phrase, prix connu avant la 10e s, 3–5 gags croissants, héros faible qui gagne grâce à sa faiblesse, twist **montré**, question finale, retour sur le plan 1.
5. Longueur : ~150 mots/minute ; viser 60–120 s ; une phrase = un plan.
6. Exécuter `script_check` (contrats + anti-recopiage + structure) et corriger chaque ligne `CHECK`.
7. Écrire `roblox.story.v1` dans `OUT/`, avec `verdict`, `gaps`, `jaw_drop_test`.
8. Demander le gate. S'arrêter.

## Porte d'entrée

Refuser de générer si la `premise` est vide. **Toujours demander la langue avant chaque F01** : `/langue en | fr | de` (anglais, français, allemand). Aucune langue par défaut, aucune devinette. La langue choisie est stockée par `story_id` et réutilisée par F02, puis effacée pour le prochain F01.

## Références

- `references/STORY_RULES.md`
- `references/VIRAL_PATTERNS.md`
- `references/TITLE_SCRIPT_STYLE.md`
- `references/SCRIPT_RULES.md`
- `../../CONTRACTS.md` (`roblox.story.v1`)
