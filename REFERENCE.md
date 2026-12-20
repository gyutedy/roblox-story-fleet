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

Actives : `/start`, `/aide`, `/langue en|fr|de`, `/run F01 <règle>`, `/run F02`, `/run F03`, `/run F04`, `/gate`, `/oui`, `/non`, `/statut`, `/budget`, `/seuil N`, `/abort`, `/deploy`.

Prévues (non câblées) : `/script`, `/audio`, `/align`, `/transcris`. Alias non déclarés présents dans le code : `/help`, `/status`, `/cout`, `/limite`, `/stop`, `/language`, et `oui`/`non` sans slash — à déclarer ou supprimer.

Gates retenus :
1. Après F01 : lecture humaine du script et des `gaps[]`, puis `/oui` → `gate=valide` ; `/non` → `ouvert`.
2. Après F03 : gate storyboard avant F04.

Vocabulaire de statut retenu : **`running | attente | done | error`**, avec `gate_required` et `busy` pour les refus de lancement. En `attente`, `/statut` affiche la dernière erreur et invite à relancer `/run F01` ou `/run F02`.

Retry `high demand` : aucun repli dégradé. `retry: true` → `status: "attente"` dans `runs/state.json`, dernière erreur dans `last`, relance manuelle via `/run`. `/abort` met `busy=false` et `status="error"`.

Ops : `gh workflow run fleet.yml` (ou `workflow_dispatch` depuis l'onglet Actions), déploiement du Worker par `.github/workflows/deploy-edge.yml`, webhook Telegram enregistré une seule fois. Chromium/SwiftShader CPU pour F03, runners GitHub Actions gratuits pour F00/F01/F02/F04. `/budget` après chaque run ; aucun rendu relancé sans `/oui`.

## 5. Spécification moteur (F03/F04)

- Frame = fonction pure de `t`, graine par hash, jamais `Math.random()`.
- three.js + Playwright/Chromium + ffmpeg ; pas de Blender, pas de Remotion, pas de générateur d'images.
- `window.renderFrame(t)` → JPEG → `image2pipe` → H.264 crf 18, 30 fps, `+faststart`.
- Rendu par parties, reprise des parties existantes, concaténation avec ré-encode, vérification frames/durée.
- Aperçu 360×640 ; planches de 30 frames (6×5) numérotées ; QA sur chaque frame.
- Final 1080×1920, 30 fps, AAC -14 LUFS ; variante 16:9 depuis le même plan.

Règles visuelles : `fit(box)`, safe area 6 % haut/côtés, bande de captions sous 66,5 % avec baseline 71 %, lentille 24-50, caméra ≥ 0,4 d'un mesh et ≥ 0,35 au-dessus du sol, deux transitions seulement, mouvement dans ≥ 2/3 des plans, pas deux fois le même angle. Look : `NoToneMapping`, pas d'ACES, bloom ≥ 1,15, matériaux mats, peau roughness ≈ 0,78, cheveux ≈ 0,68, soleil blanc, ciel bleu, ombres grises douces, clé à 45° + rim. Visages Roblox acceptés ; stickers mats avec `alphaTest`, exclus du GTAO, taille ≈ 0,9×, centrés 0,04 sous le centre, couche `talk/blink/look` sur le mot.

Silences retenus : début `-50 dB`, internes `-45 dB` / 0,25 s minimum. La valeur `-38 dB d=0.18` de `CONTRACTS.md` est obsolète (voir dette).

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

- **Opérationnel** : F00 (bot webhook, gates, attente, budget), F01 (Hydrogen + attente + contrôle 10 titres), F02 (TTS + alignement + garde-fou).
- **Rendu opérationnel avec le kit Roblox** : F03 (`f03_render`, moteur `roblox_kit_v7`, `chars.js` + `suburb.js` + `look.js` + visages stickers, Chromium/SwiftShader CPU sur GitHub Actions, kit stable `buildSuburb` restauré (GLB Brookhaven en inventaire), frames JPEG + `review_<sid>.json`) et F04 (`f04_deliver`, mux ffmpeg, MP4 9:16/16:9 + planche + `render_<sid>.json`). Test réel : 150 frames / 5 s, `verdict: KEEP`.
- **Non câblés** : `/script`, `/audio`, `/align`, le pont Gemini, le gardien `MRM_CUSTOS.py` équivalent, `check_codex.py`, `TRACKING/CODEX_LOG.md`, les dossiers `IN/` et `OUT/`.
- Les mentions « rien n'est codé » dans `BLUEPRINT.md` et `CODEX.md` sont **obsolètes**.

## 8. Dette et incohérences à résoudre

1. `F01_CERVEAU/REFERENCE.md` manquant (convention OMNIS).
2. Les cinq `*-gemini/REFERENCE.md` plats doivent devenir des `*-gemini/references/` ou être supprimés au profit de la racine.
3. `RITES.md` omet `/langue` et déclare `/transcris` non câblé.
4. Aliases non déclarés dans le code (`/help`, `/status`, `/cout`, `/limite`, `/stop`, `/language`, `oui`, `non`).
5. `CONTRACTS.md` : `silence_crosscheck` obsolète ; `en_us` non modélisé ; `language`/`provider` absents du schéma story.
6. Noms de sortie F04 divergents : `roblox.render.v1` / `render_<sid>.json` / `render.json`.
7. Noms de secret divergents : `TG_WEBHOOK_SECRET` / `TELEGRAM_WEBHOOK_SECRET`.
8. `RITES.md` classe `roblox-spend` et `roblox-bot-lock` comme Volumes au lieu de Dicts.
9. Aucune vérification finale automatique (`check_codex.py`, gardien) ; aucun `opencode.jsonc` dans le dépôt.
10. Règle de branche dédiée (OMNIS `codex/light-*`) non adoptée.
11. Sources externes (`transcritpt.txt`, ZIP, MURUS, OMNIS) citées mais non embarquées.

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
