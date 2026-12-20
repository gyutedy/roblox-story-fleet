---
name: f01-cerveau
description: Génère à l'infini des scripts originaux de shorts Roblox « In this town / In this world » : 10 titres, choix humain, script vérifié, gate. Utiliser quand on veut de nouvelles idées, un nouveau titre ou un nouveau script. Ne rend jamais de vidéo.
---

# F01 — Cerveau

## Mission

Produire un script original et *faces à l'humain* à partir d'une nouvelle règle. C'est la seule frégate qui décide de l'histoire. Elle ne touche ni à la voix ni aux pixels.

## Règles bloquantes

- S'inspirer du format, **jamais** recopier une histoire, un nom, une voix ou une frame d'une chaîne.
- Le détecteur anti-5-mots doit passer : aucune suite de 5 mots identique aux échantillons de référence. Il est **actif** : `ops/story.py` compare des empreintes SHA-1 de runs de 5 mots (`F01_CERVEAU/CODEBASE/samples_ngrams.json`, 1 837 empreintes, aucun texte d'échantillon dans le dépôt). Un run partagé par 2 échantillons ou plus est une phrase maison et reste autorisé.
- Tout manque va dans `gaps[]` ; aucun chiffre ni date inventés.
- Test du menton obligatoire : si la fin ne surprend pas l'opérateur, le script est `REJECT`. Il est horodaté par `/oui` ou `/non` (`ops/story.apply_gate`).
- Gate `/oui` obligatoire avant F02.

## Séquence

1. Lire les références (`STORY_RULES`, `VIRAL_PATTERNS`, `TITLE_SCRIPT_STYLE`, `SCRIPT_RULES`).
2. Le prompt impose **10 titres numérotés** : titre, monde en une phrase, trait du narrateur, décors réutilisables. Aucun ne reprend un monde/nom d'échantillon. Un `titles_count_<n>` différent de 10 ouvre un `gap` (et donc `REJECT`).
3. L'opérateur choisit avec **`/titre N`** (`ops/story.choose_title`) : `chosen_title` et `title_rank` sont écrits dans `story_<sid>.json`, `title_choice = "human"`.
4. Le script écrit : règle dès la première phrase, prix connu avant la 10e s, 3–5 gags croissants, héros faible qui gagne grâce à sa faiblesse, twist **montré**, question finale, retour sur le plan 1.
5. Longueur : ~150 mots/minute ; viser 60–120 s ; une phrase = un plan.
6. Contrôles automatiques avant écriture : `schema_version`, `rule`, `ending_question`, 10 titres, anti-5-mots. Chaque échec ouvre un `gap` et force `verdict: REJECT`.
7. Écrire `roblox.story.v1` dans `runs/<sid>/`, avec `checks`, `gaps`, `jaw_drop_test`, `title_choice`.
8. Demander le gate. S'arrêter.

## Porte d'entrée

Refuser de générer si la `premise` est vide. **Toujours demander la langue avant chaque F01** : `/langue en | fr | de` (anglais, français, allemand). Aucune langue par défaut, aucune devinette. La langue choisie est stockée par `story_id` et réutilisée par F02, puis effacée pour le prochain F01.

## Références

- `references/STORY_RULES.md`
- `references/VIRAL_PATTERNS.md`
- `references/TITLE_SCRIPT_STYLE.md`
- `references/SCRIPT_RULES.md`
- `../../CONTRACTS.md` (`roblox.story.v1`)
