# ROBLOX STORY FLEET — REFERENCE TECHNIQUE RACINE

Ce fichier est l'**autorité technique** du projet. `SKILL.md` est l'autorité pour les règles, les gates et le pipeline ; en cas de conflit, `SKILL.md` gagne sur le fond, ce fichier gagne sur les détails d'implémentation. Les `F0X_*/REFERENCE.md` et les dossiers `references/` sont des vues détaillées, jamais des sources concurrentes.

## 1. Périmètre d'exécution

- Le PC est une télécommande. Aucun job de génération, voix, rendu, mixage ou QA ne tourne localement.
- Orchestration/calcul : `.github/workflows/fleet.yml` sur `workflow_dispatch`, runners GitHub Actions gratuits sur repo public (F01–F04). Bot Telegram : Cloudflare Worker `edge/worker.js`, déployé par `.github/workflows/deploy-edge.yml`.
- Bot en webhook Cloudflare Worker (`edge/worker.js`) : zéro conteneur au repos. Whitelist sur `chat_id` **et** callbacks.
- Un seul token Telegram pour ce projet ; jamais de secret en clair dans un fichier, un log ou un message.
- Une seule frégate active à la fois ; `/run` refusé si `busy` ou si le gate requis n'est pas `valide`.
- Ne jamais déclarer un livrable sans l'avoir lu : durée, résolution, fps et LUFS doivent être mesurés.
- Ne jamais inventer une valeur : les manques vont dans `gaps[]`.

## 2. Cartographie source de vérité

```
roblox-story-fleet/
├── SKILL.md              ← règle, pipeline, gates
├── REFERENCE.md          ← ce fichier, détails techniques
├── RITES.md              ← commandes déclarées / interdits
├── CONTRACTS.md          ← schémas
├── BLUEPRINT.md, CODEX.md, SETUP_TELEGRAM.md, AGENTS.md
├── F00_MASTER_OF_WATCH/  ← bot, gates, attente, budget
├── F01_CERVEAU/          ← script Hydrogen
├── F02_RESONANCE/        ← voix TTS + alignement Whisper
├── F03_FULGUR/           ← storyboard + moteur three.js
├── F04_MACHINA/          ← captions, QA, livraison
└── */<nom>-gemini/SKILL.md ← pointeurs vers la racine
```

État : `runs/state.json` dans le dépôt (`busy`, `gate`, `status`, `current`, `last`, `attente`, budget).
Contrats : `runs/<sid>/` (`story_<sid>.json`, `voice_<sid>.json`, `shots_<sid>.json`, `review_<sid>.json`, `render_<sid>.json`).
Livrables : MP4 et planches dans une Release GitHub taguée `<sid>` (liens `raw.githubusercontent.com`).
Secrets : GitHub Actions `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USER_ID`, `GEMINI_API_KEY` ; secrets Cloudflare pour le Worker. Le fallback NIM est désactivé : aucune clé NVIDIA requise.

`sid = sha1(premise + "|" + langue)[:12]`. Même règle + même langue = même fichier écrasé.

Modèles : `gemini-4-hydrogen` via `POST /v1beta/interactions` (F01 uniquement) ; Gemini TTS `gemini-2.5-flash-preview-tts`, voix `Puck` (F02) ; faster-whisper `small` à 16 kHz (alignement) ; three.js + Chromium + ffmpeg (F03/F04). Kimi NIM (`moonshotai/kimi-k2-*`) est du code présent mais **désactivé** depuis le passage en Hydrogen-only.

## 3. Contrats figés

### `roblox.story.v1` — `story_<sid>.json`

`schema_version`, `premise`, `language` (`en|fr|de`), `titles[10]` de `{rank, title, world, sets[]}`, `chosen_title`, `rule` (< 10 mots), `price_known_by_s` (≤ 10), `hero` `{trait, wins_because_of_it}`, `beats[3-5]` de `{kind, sentence, visual, bigger_than_previous}`, `twist` `{shown_not_told, image, reason}`, `ending_question`, `narration[]` de `{speaker, text, fr_control}`, `word_count`, `duration_target_s`, `loop_back_to_shot`, `jaw_drop_test`, `gaps[]`, `verdict`, `provider` (`hydrogen` ou `gemini_chat`), `model`, `checks`.

Contrôles : `len(titles)==10` sinon `gaps: ["titles_count_<n>"]` ; règle non vide ; `price_known_by_s<=10` ; beats 3-5 ; twist montré ; question finale ; anti-5-mots ; `REJECT` si `gaps` non vide.

### `roblox.voice.v1` — `voice_<sid>.json`

`schema_version`, `language`, `voice_id`, `pitch_multiplier` 1,35, `speed_multiplier` 1,25, `audio_url`, `duration_s`, `words[]` `{text, start, end, confidence}`, `silence_crosscheck`, `mix_lufs` -14, `sfx_after_word`, `gaps[]`, `verdict`. Sortie courte → `gaps: ["tts_too_short"]`, `retry: true`.

### `roblox.shots.v1` — `shots_<sid>.json`

`schema_version`, `size` `[1080,1920]`, `fps` 30, `duration_s`, `shots[]` `{id, t0, t1, set, camera{move,yaw,pitch,lens,fit_box}, cast[], face{expression,talk,blink,look[]}, props[], sfx[], caption}`, `transitions` `["cut","whip"]`, `caption_baseline` 0,71, `green` `{renderer:"three.js",engine:"github_actions_swiftshader",deterministic:true}`, `gaps[]`, `verdict`.

### `roblox.render.v1` — `render_<sid>.json`

`schema_version`, `video_url`, `duration_s`, `frames`, `resolution` `[1080,1920]`, `fps` 30, `variants` `["9:16","16:9"]`, `audio` `"AAC -14 LUFS"`, `checks{every_frame_previewed,sheets_opened,categories[],duration_verified,resolution_verified}`, `qa_score`, `last_good_version_kept`, `gaps[]`, `verdict`. Catégories QA : `CLIP`, `POSE`, `FACE`, `DETAIL`, `CAMERA`, `LIGHT`, `CONTINUITY`.

Autres fichiers : `review_<sid>.json` (F03), `storyboard.jpg`, `qa_report.md`, `lessons.md`, `video_916.mp4`, `video_169.mp4`.

Règles communes : `schema_version` obligatoire ; `null` et chaînes vides interdits dans les livrables ; `fr_control` = revue humaine uniquement ; le livrable est `narration[].text` (le champ `en_us` théorique n'est pas encore modélisé).

Gardien prévu : `check-in` (schéma, clés, fichiers, anti-5-mots) / `check-out` (durée, résolution, gaps, verdict), sortie `VICTORIA — validation OK` ou `VICTORIA FAIL`.

## 4. Commandes et gates

Actives : `/aide`, `/langue en|fr|de`, `/run F01 <règle>`, `/titre N`, `/run F02`, `/run F03`, `/run F04`, `/gate`, `/oui`, `/non`, `/statut`, `/budget`, `/seuil N`, `/abort`.

Non câblées (prévues) : `/script`, `/audio`, `/align`, `/transcris`, `/deploy`. Alias tolérés dans le Worker : `/help`, `/status`, `/limite`, `/stop`, `/language`, et `oui`/`non` sans slash.

Gates retenus :
1. Après F01 : l'opérateur lit le script et les `gaps[]`, peut changer de titre avec `/titre N`, puis `/oui` → `gate=valide` et `jaw_drop_test` horodaté dans `story_<sid>.json` ; `/non` → `gate=ouvert` et `verdict=REJECT`.
2. Après F03 : gate storyboard avant F04.

Vocabulaire de statut retenu : **`running | attente | done | error`**, avec `gate_required` et `busy` pour les refus de lancement. En `attente`, `/statut` affiche la dernière erreur et invite à relancer `/run F01` ou `/run F02`.

Retry `high demand` : aucun repli dégradé. `retry: true` → `status: "attente"` dans `runs/state.json`, dernière erreur dans `last`, relance manuelle via `/run`. `/abort` met `busy=false` et `status="error"`.

Ops : `gh workflow run fleet.yml` (ou `workflow_dispatch` depuis l'onglet Actions), déploiement du Worker par `.github/workflows/deploy-edge.yml`, webhook Telegram enregistré une seule fois. Chromium/SwiftShader CPU pour F03, runners GitHub Actions gratuits pour F00/F01/F02/F04. `/budget` après chaque run ; aucun rendu relancé sans `/oui`.

## 5. Spécification moteur (F03/F04)

- Frame = fonction pure de `t`, graine par hash, jamais `Math.random()`.
- three.js + Playwright/Chromium + ffmpeg ; pas de Blender, pas de Remotion, pas de générateur d'images.
- `window.renderFrame(t)` → JPEG → `image2pipe` → H.264 crf 18, 30 fps, `+faststart`.
- Rendu par parties, reprise des parties existantes, concaténation avec ré-encode, vérification frames/durée.
- Planches de 30 frames (6×5) numérotées (`storyboard_<sid>.jpg`), une par tranche de 30 frames.
- Final 1080×1920, 30 fps, AAC -14 LUFS ; variante 16:9 par **recadrage** d'une bande 16:9 (`crop=1080:608`, calée à 30 % du haut), jamais par étirement.
- Caméra : `web/camera.js` — clés `camera.keys` (`[u, loc, look, lens]`) quand le plan en fournit, sinon cadrage automatique par couronne de points de vue avec **raycast** : un point de vue qui traverse un mesh du décor ou qui sort la tête du cadre est rejeté.
- Mode sonde : `python ops/render.py --sid <sid> --frames 10` rend N plans au hasard (ou une liste) et publie `probe_<sid>.jpg` + verdicts (frame unie, caméra bloquée, tête hors cadre) — aucun rendu complet.
- Captions : brûlées par F03 dans le canvas (fenêtre de 3 mots, mot actif en jaune) à partir des temps réels `voice_<sid>.json → words[]` ; F04 les vérifie, il ne les rajoute pas.
- Timeline : `ops/timeline.py` garantit des plans contigus (aucun chevauchement), 18–30 plans/minute, aucun plan > 4,5 s, bornes alignées sur la grille de 30 fps, mouvement de caméra différent d'un plan à l'autre.
- Honnêteté F04 : refus si les frames rendues ne couvrent pas la voix (`frames/30 + 0,5 < durée audio`), et `not_verified[]` liste explicitement ce qui n'a pas été contrôlé à l'œil.

Règles visuelles : `fit(box)`, safe area 6 % haut/côtés, bande de captions sous 66,5 % avec baseline 71 %, lentille 24-50, caméra ≥ 0,4 d'un mesh et ≥ 0,35 au-dessus du sol, deux transitions seulement, mouvement dans ≥ 2/3 des plans, pas deux fois le même angle. Look : `NoToneMapping`, pas d'ACES, bloom ≥ 1,15, matériaux mats, peau roughness ≈ 0,78, cheveux ≈ 0,68, soleil blanc, ciel bleu, ombres grises douces, clé à 45° + rim. Visages Roblox acceptés ; stickers mats avec `alphaTest`, exclus du GTAO, taille ≈ 0,9×, centrés 0,04 sous le centre, couche `talk/blink/look` sur le mot.

Silences retenus : début `-50 dB`, internes `-45 dB` / 0,25 s minimum.

Voix : le TTS sort en 24 kHz, donc le filtre est `asetrate=24000*1,35` (et non `44100*1,35`, qui donnait un pitch ×2,48) puis `atempo=1,25/1,35`. Voir `ops/voice.py` (`ASETRATE`).

## 6. Propriétaires du détail

| Domaine | Fichier propriétaire |
|---|---|
| Story, titres, twist | `F01_CERVEAU/references/STORY_RULES.md`, `VIRAL_PATTERNS.md`, `TITLE_SCRIPT_STYLE.md`, `SCRIPT_RULES.md` |
| Voix et timing | `F02_RESONANCE/references/VOICE_RULES.md` |
| Caméra | `F03_FULGUR/references/CAMERA_RULES.md` |
| Look | `F03_FULGUR/references/LOOK_RULES.md` |
| Visages | `F03_FULGUR/references/FACE_RULES.md` |
| Décor | `F03_FULGUR/references/WORLD_RULES.md` |
| Animation | `F03_FULGUR/references/ACTING_RULES.md` |
| QA | `F04_MACHINA/references/QA_RULES.md` |
| Livraison | `F04_MACHINA/references/DELIVERY.md` |
| Commandes/gates | `RITES.md`, `F00_MASTER_OF_WATCH/SKILL.md` |

## 7. État réel

- **Exécution** : GitHub Actions (`fleet.yml`) pour F01–F04, Cloudflare Worker (`edge/worker.js`) pour le bot. **Modal est abandonné** (plus de crédits gratuits) ; le code Modal est dans `archive/modal/` et n'est plus importé.
- **Opérationnel** : F00 (bot edge, gates, `/titre`, budget = temps de job), F01 (Hydrogen + contrôle 10 titres + anti-5-mots réel), F02 (TTS + pitch corrigé + alignement + timeline vérifiée), F03 (kit three.js `roblox_kit_v8`, captions synchronisées mot à mot), F04 (mux + 16:9 recadré + refus si les frames ne couvrent pas la voix).
- **Auto-tests** : `python ops/selftest.py` (timeline, anti-copie, état flotte, garde-fous de livraison) et `python ops/timeline.py --selftest`, exécutés par `deploy.yml` à chaque push.
- **Inventaire des décors** : `python ops/assets.py` régénère `F03_FULGUR/CODEBASE/sets.json` depuis le GLB, sans Modal (sortie identique à l'ancienne app).
- **Non câblés** : `/script`, `/audio`, `/align`, `/deploy`, la revue visuelle automatisée des planches, les dossiers `IN/` et `OUT/`.
- **Décor de rendu : Brookhaven** (`assets/brookhaven_rp.glb`, 218 meshes, normalisé à 120 unités de large, zones de `sets.json`). `kit/examples/suburb.js` n'est plus que le **secours** si le GLB ne charge pas (`decor: suburb_fallback`).

## 8. Dette et incohérences à résoudre

1. `F01_CERVEAU/REFERENCE.md` manquant (convention OMNIS).
2. Les `*-gemini/REFERENCE.md` plats doivent devenir des `*-gemini/references/` ou être supprimés au profit de la racine.
3. `CONTRACTS.md` : `silence_crosscheck` encore décrit en `-38 dB` ; `en_us` non modélisé.
4. La revue visuelle des planches n'est pas automatisée : F04 déclare honnêtement `not_verified[]`.
5. `GEMINI_MODEL` par défaut `gemini-4-hydrogen` n'est pas le modèle réellement observé (`gemini-3.1-flash-lite`) : à fixer dans les variables du dépôt.
6. Le GLB Brookhaven (28 Mo) est commité : le déplacer vers une Release allégerait le dépôt (le serveur le lit à `/assets/`).
7. Règle de branche dédiée (OMNIS `codex/light-*`) non adoptée.
8. Sources externes (`transcritpt.txt`, ZIP, MURUS, OMNIS) citées mais non embarquées.

## 9. Auto-vérification finale

- [ ] `SKILL.md` lu en entier avant toute action.
- [ ] Langue demandée avant F01.
- [ ] Script `provider: hydrogen`, 10 titres, `gaps[]`, gate `/oui`.
- [ ] Voix réalignée sur l'audio final, pas de sortie courte.
- [ ] Storyboard validé avant F04.
- [ ] Chaque frame vérifiée avant `KEEP`.
- [ ] Durée, résolution, fps, LUFS mesurés avant livraison.
- [ ] Aucun secret en clair, aucun contenu copié, aucun job sur le PC.
- [ ] `schema_version` présent dans chaque contrat produit.

Puis tu t'arrêtes. Tu ne publies jamais.
