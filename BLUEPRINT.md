# BLUEPRINT — Roblox Story Fleet

## Vision

 Produire à l'infini des shorts Roblox originaux « In this town / In this world » (règle étrange, gags, twist), en 9:16 **et** 16:9, voix EN/FR/DE, animés **100 % en code** (three.js + Chromium/SwiftShader sur GitHub Actions). L'histoire est la seule variable qui fait les vues ; le reste est une fondation technique mesurée, répétable, contrôlable depuis Telegram.

**Décision utilisateur : les fichiers Roblox (visages classiques + tête-modèle) sont acceptés.** On les embarque comme assets de référence ; le risque de droits est assumé. Le reste des techniques est piqué dans les RESOURCES ci-dessous, jamais les histoires/personnages/scripts des chaînes YouTube.

## Non-négociables

1. **Le PC est une télécommande. Aucun job ne tourne sur le PC.** Story, voix, rendu, mixage et contrôle qualité s'exécutent dans GitHub Actions. Le rendu local déjà fait ici ne sert qu'à valider la chaîne.
2. **Bot en webhook**, pas de polling 24/7 : zéro conteneur au repos, zéro coût inactif. Whitelist par `TELEGRAM_ALLOWED_USER_ID`, un seul token Telegram pour ce projet.
3. **Une seule frégate à la fois**, gates humains obligatoires (`/oui` / `/non`), jamais deux rendus en parallèle sur le même projet.
4. **Contrats versionnés** entre frégates (`schema_version` obligatoire, `null` et chaînes vides interdits dans les livrables). Une capacité = un seul propriétaire ; aucune frégate ne partage ses skills avec une autre.
5. **Rites** : l'agent refuse toute commande non déclarée dans `RITES.md`. `gh workflow run`, `git push` passent par boutons `perm:approve` / `perm:deny`.
6. **Secrets** : secrets GitHub Actions (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USER_ID`, `GEMINI_API_KEY`) et secrets Cloudflare pour le Worker, jamais de token en clair dans les fichiers ni dans le chat. Le fallback NIM est désactivé : aucune clé NVIDIA requise.
7. **Honnêteté** : aucun chiffre inventé ; les manques vont dans `gaps[]` ; jamais de « livré » sans fichier lisible, durée et résolution vérifiées.
8. **Déterminisme** : toute image est fonction pure de `t` ; aucun `Math.random()` ; graine par hash.
9. **Originalité** : on prend la *méthode*, jamais le contenu des autres créateurs (histoires, noms, voix, frames).

## Ressources intégrées (ce qu'on pique)

| Source | Ce qui est gardé |
|---|---|
| `transcritpt.txt` (6 vidéos) | 4 règles du hit, pitch ×1,36 / vitesse ×1,25, corps mesurés, marche, lumière 45° + rim, rue de 400 m, 3 agents, garder le dernier bon jeton |
| `ai-with-shane-robloxshorts` | `camera.js fit()`, `align.py` (alignment + loudness + lip-sync), CanvasTexture sur face +Z, captions mot actif, `render-all.js` par parties |
| `in-this-town-skill` | plan JSON déclaratif (`shots`, `lines`, `words`), `--sheet`, `--still` |
| `Roblox Animation.zip` / `blocky-3d-story-video.skill` | 9 portes, script checker anti-5-mots, face/cast sheets, `qa_score.py`, `lessons.md`, visages vivants, 2 transitions, captions 71 % |
| `drive-download` / `roblox-town-shorts` | visages Roblox acceptés, tête-modèle, cheveux, atlas vêtements, `RULES.md` (NoToneMapping, bloom 1,15, lentille 24-50, caméra ≥0,4), `CHECK_BRIEF.md` 7 catégories |
| `TECHPRIEST` | `gh workflow run`, `RITES.md`, watchdog, permissions Approuver/Refuser |
| `OMNIS_LIGHT` | frégates F0X, `IN/OUT/CODEBASE`, gardien, gate après F01, bot webhook |
| `MURUS` | axiom « PC = télécommande », `runs/state.json` lock + spend, `/seuil`, Release GitHub + liens directs, `gaps[]` |

## Flux

```
Telegram (webhook Cloudflare Worker)
        │  /run F01
        ▼
F00_MASTER_OF_WATCH ──gate──► F01_CERVEAU (10 titres → script → CHECK)
                                   │ /oui
                                   ▼
                               F02_RESONANCE (voix EN/FR/DE + mots réels + mix)
                                   ▼
                              F03_FULGUR (three.js GitHub Actions + planches)
                                   │ /oui storyboard
                                   ▼
                              F04_MACHINA (captions, mux, QA, livraison)
        │
        └─ /statut · /budget · /abort · /deploy · /gate · /non
```

## Axes verrouillés

- Rendu : **three.js + Playwright/Chromium + ffmpeg**, pas de Blender, pas de Remotion, pas de générateur d'images.
- Assets Roblox : **acceptés** (décision utilisateur).
- Caméra : `fit()` par boîte, zone sûre, faces dans le haut du cadre.
- Voix : trois langues (EN/FR/DE), langue toujours demandée avant F01, timeline reconstruite sur l'audio retondu.
- Visages : stickers Roblox + couche code `talk / blink / look` sur le mot porteur.
- Sorties : 9:16 1080×1920 30 fps et 16:9 depuis le même plan.

## Phases

1. **Blueprint** (ce dossier) — documentation, zéro code. ✅
2. **Fondation** — `RITES.md`, bot webhook, contrats, gardien, Volume, secrets.
3. **F01 + F02** — génération de scripts à l'infini, voix et alignement, gate.
4. **F03** — moteur three.js sur GitHub Actions (SwiftShader), planches et storyboard.
5. **F04** — QA, livraison, boucle d'apprentissage `lessons.md`.

Rien n'est codé à ce stade.
