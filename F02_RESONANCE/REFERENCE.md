# F02 — REFERENCE

## Sorties

`roblox.voice.v1` et `roblox.shots.v1` dans `OUT/`, audio et mix sur le Volume `roblox-media`.

## Vérifications

- `ffmpeg -i vo.wav -af silencedetect=noise=-38dB:d=0.18 -f null -` : recouper les débuts de phrase qui ne collent pas.
- `words[]` : chaque `end > start`, aucun chevauchement, confidence renseignée.
- `shots[]` : `t0 < t1`, aucuns chevauchements, dernier `t1 == duration_s`.
- Durée vidéo = durée audio + 0,5 s.

## Coût

TTS gratuit en priorité ; ElevenLabs seulement si l'opérateur le demande. Whisper `small` téléchargé une fois dans le runner GitHub Actions, pas sur le PC.
