# F02 Gemini — REFERENCE

## Contrat d'entrée

`roblox.story.v1` validé, avec `language` renseigné et `narration[]` non vide.

## Audio attendu

- Un seul MP3, voix unique, langue du script.
- Débit rapide : ~4,2 mots/s après réglage Modal.
- Silences supprimés dans le chat ; l'ajustement fin pitch ×1,35 / vitesse ×1,25 et `loudnorm -14 LUFS` est appliqué par Modal `/align`.
- Aucun bruit de fond, aucune musique ajoutée dans le chat.

## Ce que fait Modal ensuite

`/align` (à câbler) recevra le MP3, appliquera pitch/speed, transcrira avec faster-whisper sur l'audio final, puis écrira `roblox.voice.v1` et `roblox.shots.v1` dans le Volume `roblox-media`.

## Garde-fou

Si l'audio livré contient moins de 60 % des mots du script, `/align` refuse avec `tts_too_short` et redemande un MP3 au chat Gemini.
