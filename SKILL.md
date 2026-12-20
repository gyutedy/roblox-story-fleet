---
name: roblox-story-fleet
description: >-
  Skill complet de production de shorts Roblox « In this town / In this world » pilotés depuis Telegram et exécutés sur GitHub Actions. Reçoit une règle et une langue, produit le script, la voix, le storyboard et la vidéo 9:16/16:9. Utiliser quand l'utilisateur parle de vidéos Roblox, de règles de ville, de /run F01, de script de story Roblox ou de rendu sur GitHub Actions. Ne rend jamais sur le PC.
---

# ROBLOX STORY FLEET — SKILL COMPLET

> Documentation canonique du projet. Les dossiers `F0X_*` et leurs variantes `-gemini` ne sont que des vues sur ce contrat.

## 1. LIMITES D'EXÉCUTION

- Le PC est une **télécommande**. Aucune génération, voix, rendu, mixage ou QA ne tourne localement.
- Tout s'exécute sur GitHub Actions via `.github/workflows/fleet.yml` (`workflow_dispatch`) ; le bot Telegram est un Cloudflare Worker `edge/worker.js`, déployé par `.github/workflows/deploy-edge.yml`.
- Ne jamais prétendre avoir généré une frame, une voix ou un fichier sans l'avoir lu et mesuré.
- Ne jamais inventer un chiffre, une date ou une source. Les manques vont dans `gaps[]`.
- Aucune histoire, aucun nom, aucune voix ni image copiée d'une chaîne YouTube.

## 2. EMPLACEMENTS — SOURCE DE VÉRITÉ

```
roblox-story-fleet/
├── SKILL.md                 ← règle, pipeline, gates (autorité)
├── REFERENCE.md             ← détails techniques (autorité technique)
├── RITES.md                 ← commandes déclarées et interdits
├── CONTRACTS.md             ← schémas roblox.story.v1 / voice / shots / render
├── BLUEPRINT.md, CODEX.md   ← contexte
├── F00_MASTER_OF_WATCH/     ← bot Cloudflare Worker, gates, attente
├── F01_CERVEAU/             ← script
├── F02_RESONANCE/           ← voix + alignement
├── F03_FULGUR/              ← storyboard + rendu three.js
├── F04_MACHINA/             ← captions + QA + livraison
└── */<nom>-gemini/SKILL.md  ← variantes de chat, pointeurs vers ce fichier
```

État : `runs/state.json` dans le dépôt (`busy`, `gate`, `status`, `current`, `attente`, budget) ; contrats dans `runs/<sid>/`.
Livrables : MP4 et planches dans une Release GitHub taguée `<sid>`.
Secrets : GitHub Actions (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USER_ID`, `GEMINI_API_KEY`) et secrets Cloudflare pour le Worker. Le fallback NIM est désactivé, aucune clé NVIDIA n'est requise.

## 3. RÈGLE D'OR — LANGUE ET GATE

- La langue est **toujours demandée avant chaque F01** : `en | fr | de`. Jamais de défaut.
- Gate obligatoire après F01 : l'humain lit le script et ses `gaps[]`, puis `/oui` ou `/non`.
- Second gate après le storyboard F03, avant F04.
- Une seule frégate active à la fois ; `/statut` affiche `running | attente | done | error`.

## 4. PIPELINE — LES CINQ FRÉGATES

### F00_MASTER_OF_WATCH — contrôle

Cloudflare Worker `edge/worker.js` (déployé par `.github/workflows/deploy-edge.yml`), zéro conteneur au repos, whitelist par chat ID. Traduit les messages Telegram en jobs, tient les gates et le budget. Sur `high demand`, il ne fallback pas : `/statut` affiche `attente` et l'opérateur relance `/run F01` ou `/run F02` ; `/abort` repasse le statut en `error`.

Commandes : `/aide`, `/langue en|fr|de`, `/run F01 <règle>`, `/titre N`, `/run F02`, `/run F03`, `/run F04`, `/gate`, `/oui`, `/non`, `/statut`, `/budget`, `/seuil N`, `/abort`. `/titre N` enregistre le choix du titre dans `story_<sid>.json` ; `/oui` y horodate le test du menton ; `/non` force `verdict: REJECT`.
`/script`, `/audio`, `/align` sont prévus pour le pont Gemini et ne sont pas encore câblés.

### F01_CERVEAU — script

**IN** : règle + langue · **OUT** : `roblox.story.v1` (`story_<sid>.json`).

Hydrogen uniquement (`gemini-4-hydrogen` via l'API Interactions). Sur 503 / high demand : `retry: True`, aucun script dégradé, `/statut` passe en `attente` et l'opérateur relance `/run F01` après correction.

Contrat : `schema_version`, `premise`, `language`, `titles[10]`, `chosen_title`, `rule` < 10 mots, `price_known_by_s <= 10`, `hero` faible, `beats[3-5]`, `twist.shown_not_told`, `ending_question`, `narration[]`, `gaps[]`, `verdict`, `provider: "hydrogen"`.

Règles de story : règle énoncée dans les 3-4 premières secondes, prix connu à la 10e seconde, 3-5 gags croissants, peur ou désir d'enfant, héros faible qui gagne grâce à sa faiblesse, twist **montré** par une image, question finale, retour au plan 1. Test du menton humain : si la fin ne surprend pas, `REJECT`.

### F02_RESONANCE — voix et timing

**IN** : script validé · **OUT** : `roblox.voice.v1`, `roblox.shots.v1`, MP3.

Voix Gemini TTS, pitch ×1,35 / vitesse ×1,25, silences initiaux et internes supprimés (`-50 dB` / `-45 dB`, 0,25 s min), puis **réalignement des mots sur l'audio final** à 16 kHz avec faster-whisper. Garde-fou `tts_too_short` si moins de 60 % des mots sont transcrits. Sur saturation : `retry: True`, `/statut` passe en `attente` et l'opérateur relance `/run F02`.

Le MP3 peut venir du chat Gemini (variante `-gemini`) ; dans ce cas le transfert vers GitHub Actions se fera via `/audio` puis `/align` quand ces commandes seront câblées.

### F03_FULGUR — storyboard et rendu

**IN** : `roblox.shots.v1` · **OUT** : `review_<sid>.json`, puis frames et vidéo.

État actuel : moteur `roblox_kit_v7` branché (`CODEBASE/kit/` + `web/kit.js`, three.js + Chromium/SwiftShader CPU sur GitHub Actions) — kit stable `buildSuburb` restauré, vrais personnages Roblox, rue, visages stickers, frames JPEG + `review_<sid>.json`, `verdict: KEEP` quand les frames sont produites. Le GLB Brookhaven reste en repo/inventaire pour plus tard.

Règles verrouillées pour le moteur : caméra `fit(box)` avec safe area (6 % haut/côtés, captions sous 66,5 %), deux transitions seulement (coupe, whip pan), lentille 24-50, caméra jamais à moins de 0,4 d'un mesh, soleil blanc / ciel bleu / ombres grises douces, `NoToneMapping`, bloom ≥ 1,15, matériaux mats, clé à 45° + rim light, visages Roblox acceptés avec couche `talk / blink / look`, tout le reste généré en code.

### F04_MACHINA — captions, QA, livraison

**IN** : revue F03 · **OUT** : `roblox.render.v1`, MP4 9:16 et 16:9, rapport QA.

État actuel : assemblage et mux opérationnels — MP4 9:16/16:9 + planche + `render_<sid>.json`, `verdict: KEEP` quand les frames et l'audio sont présents.

Règles : captions 3 mots à ~71 % de la hauteur, mot actif coloré ; QA sur **chaque** frame en planches de 30 (6×5), catégories `CLIP`, `POSE`, `FACE`, `DETAIL`, `CAMERA`, `LIGHT`, `CONTINUITY` ; verdict `KEEP` seulement après correction de tout ; garder le dernier bon jeton ; H.264 `+faststart`, AAC -14 LUFS ; ne jamais publier soi-même.

## 5. VARIANTES GEMINI

Chaque frégate a un dossier `<nom>-gemini/SKILL.md` : même mission, exécutée dans le chat Gemini avec le compte de l'utilisateur (pas de clé API). Ces variantes ne lancent jamais de job : elles produisent du texte, du JSON, un MP3 ou des extraits de code que l'utilisateur transfère à Telegram.

Elles pointent toutes vers ce `SKILL.md` racine et vers `references/*.md`. Aucun `REFERENCE.md` propre n'est nécessaire dans une sous-frégate.

## 6. AUTO-VÉRIFICATION FINALE

- [ ] Langue demandée avant F01.
- [ ] Script `provider: hydrogen`, 10 titres, `gaps[]` documentés, gate `/oui`.
- [ ] Voix réalignée sur l'audio final, pas de sortie de 12 mots.
- [ ] Storyboard validé avant F04.
- [ ] Chaque frame vérifiée avant `KEEP`.
- [ ] Durée, résolution, fps et LUFS lus avant livraison.
- [ ] Aucun secret, aucun fichier copié, aucun job sur le PC.

Puis tu t'arrêtes. Tu ne publies jamais.
