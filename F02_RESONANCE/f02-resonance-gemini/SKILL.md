---
name: f02-resonance-gemini
description: Génère dans Gemini la voix d'un short Roblox à partir du script validé, avec un MP3 propre sans silences. Utiliser après F01 pour produire l'audio à envoyer à Telegram via /audio. Ne fait pas l'alignement mot par mot.
---

# F02 — Résonance (Gemini)

## Mission

Produire l'**audio** : un MP3 lu dans la langue du script, sans silences gênants, avec le rythme rapide du format. Le chat Gemini utilise son modèle TTS ; aucun appel API direct n'est nécessaire.

## Règles bloquantes

- Lire uniquement le script `roblox.story.v1` validé.
- Langue déjà choisie en F01 ; ne pas la changer.
- Voix stable d'un épisode à l'autre (même timbre).
- **Supprimer les blancs** : pas de pause entre les phrases ; enchaînement serré.
- Ne pas produire de fichier de timings : l'alignement est fait par `/run F02` sur GitHub Actions.

## Porte d'entrée

Demander le script validé et la langue. Refuser si `narration[]` est vide.

## Séquence

1. Extraire les lignes de `narration[].text` dans l'ordre.
2. Générer la voix en une seule passe, ton conteur rapide et légèrement étrange.
3. Couper les silences internes et le silence de début/fin.
4. Donner le MP3 et indiquer qu'il sera envoyé dans Telegram avec `/audio` puis `/align` — ces deux commandes sont à câbler dans le bot.

## Sorties

Fichier MP3 + texte lu. Le reste (`voice.json`, `shots.json`) est produit par `/run F02` sur GitHub Actions.

## Références

Voir `../../../SKILL.md` (contrat unique) et `../references/VOICE_RULES.md`.
