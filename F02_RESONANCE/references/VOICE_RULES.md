# VOICE_RULES — voix et timing

## Son « In this town »

Le son n'est pas une voix spéciale : c'est une voix normale montée en hauteur et accélérée.

- Pitch : **×1,35** (vidéo 1 : ×1,36 ; vidéo 4 : `asetrate=44100*1.35,aresample=44100`, 164 Hz → 216 Hz).
- Vitesse : **×1,25** (4,2 mots/s mesurés dans le kit `roblox-town-shorts`).
- Démarrage de la voix à 0,4 s.
- `Auto Tag` / tags entre crochets pour les intentions (`[calm storyteller, curious]`, `[panicked, whispering]`).
- Une voix fixe par rôle, conservée d'un épisode à l'autre.

## Alignement

- Script découpé en phrases/clauses dans l'ordre parlé.
- `align.py` (kit Shane) : alignment forcé → `vo.wav`, `data.js` (groupes de 3 mots, enveloppe de volume, début/fin de phrases).
- `silencedetect` pour recouper les faux départs.
- Chaque plan est calé sur le début de la phrase moins ~0,05 s.
- 18–30 plans par minute ; aucun plan > 4,5 s.

## Mix

- SFX juste après le mot (jamais dessus : les auto-captions se trompent).
- Musique ~8 dB sous la voix (`volume=-4.4dB`).
- `loudnorm=I=-14:TP=-1.5:LRA=11`.
- Captions : 3 mots, mot actif coloré, à ~71–74 % de la hauteur.

## Deux langues

Même script, deux pistes ; on ne réécrit pas l'histoire. Les nombres sont écrits comme on les prononce dans la piste voix, et corrigés à la main dans les captions.
