---
name: f02-resonance
description: Prépare la voix et le timing d'un short Roblox : TTS EN/FR/DE, pitch et vitesse mesurés, suppression des silences, alignement mot par mot sur l'audio final, mix à -14 LUFS et plan de plans. Utiliser après validation de F01. Ne rend pas de vidéo.
---

# F02 — Résonance

## Mission

Transformer le script validé en une piste audio datée et en plan de plans. La voix est l'horloge : aucun plan n'est posé à l'estime.

## Règles bloquantes

- Durées réelles des clips, jamais de timing estimé.
- Pitch ×1,35 / vitesse ×1,25 pour le son « Roblox » ; base de voix libre.
- Trois langues (EN/FR/DE), toujours demandées puis stockées par `story_id`.
- Silences enlevés : début `-50 dB` et silences internes `-45 dB` / 0,25 s minimum ; **timings réalignés après la coupe**.
- SFX placés **après** le mot parlé, jamais dessus.
- Mix final à -14 LUFS ; aucun clip non vérifié livré.

## Séquence

1. Lire `roblox.story.v1` validé et choisir la langue.
2. Générer la voix en une seule requête (Gemini Puck gratuit ou ElevenLabs) ; appliquer pitch/speed avec ffmpeg `asetrate`.
3. Rééchantillonner l'audio retondu à 16 kHz, transcrire avec faster-whisper (`small`) pour obtenir `words[]` sur l'audio final.
4. Écrire `roblox.voice.v1` : durée, mots, langue, `gaps[]`.
5. Construire `roblox.shots.v1` : un plan par temps de phrase, 0,5–2,5 s, nom du décor dans chaque ligne, caméra, acteurs, visage, accessoires, SFX, caption.
6. Mixer voix + SFX + musique à -14 LUFS ; envoyer une planche de contrôle au gate.

## Références

- `references/VOICE_RULES.md`
- `../../CONTRACTS.md` (`roblox.voice.v1`, `roblox.shots.v1`)
