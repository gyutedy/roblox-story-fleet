# RITES — Roblox Story Fleet

## Projet

`roblox-story-fleet` — shorts Roblox « In this town / In this world » pilotés depuis Telegram, exécutés sur GitHub Actions. Le PC ne fait qu'envoyer des commandes et lire les résultats.

## Installer

- Le workflow `.github/workflows/fleet.yml` est actif sur `workflow_dispatch` ; le repo public rend les runners standard gratuits.
- Le bot Telegram est le Cloudflare Worker `edge/worker.js`, déployé par `.github/workflows/deploy-edge.yml`.
- Secrets GitHub : `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USER_ID`, `GEMINI_API_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `FLEET_DISPATCH_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `REGISTER_SECRET`, `EDGE_URL`. Aucune clé NVIDIA requise : le fallback NIM est désactivé.
- `FLEET_DISPATCH_TOKEN` est un PAT avec `actions:write` et `contents:write`, stocké uniquement comme secret Cloudflare `GITHUB_TOKEN`.
- Enregistrer le webhook Telegram une seule fois via `GET <worker>/register?token=<REGISTER_SECRET>`.
- Un seul token Telegram pour ce projet. Un deuxième bot sur le même token provoque des conflits.

## Lancer

```
/start | /aide              aide et liste des commandes
/langue en|fr|de            obligatoire avant chaque F01
/run F01 <règle>            titres + script (10 titres → choix → script → CHECK)
/titre N                    choisit le titre N parmi les 10 proposés
/recheck                    réévalue un script existant sans le régénérer
/run F02                    voix + alignement + timeline
/run F03                    storyboard et frames three.js sur GitHub Actions
/run F04                    assemblage, 16:9 recadré, livraison Release
/gate                       présente les livrables à valider
/oui                        valide le gate, horodate le test du menton dans story_<sid>.json
/non                        refuse et force verdict=REJECT
/statut                     état : frégate, gate, busy, dernière réponse
/budget                     temps de job cumulé + seuil
/seuil N                    alerte budget (N=0 désactive)
/abort                      arrêt du job courant

Non câblés : /transcris, /deploy (déploiement = push sur main → deploy-edge.yml).
```

Toute commande `/run` refuse de démarrer si une autre frégate est `busy` ou si le gate requis n'est pas `valide`.

## Tester

- `/statut` après chaque commande : doit répondre avec un vocabulaire strict `running | started | gate_required | busy | done | error`.
- Vérifier qu'aucun job ne tourne quand `runs/state.json` indique `busy: false`.
- Avant chaque rendu : une planche de 8–12 stills est envoyée dans le chat ; le rendu complet n'est lancé qu'après `/oui`.
- Contrôles automatiques : `python ops/selftest.py` (timeline, anti-copie 5 mots, gate/titre, garde-fous de livraison) — exécuté aussi à chaque push par `deploy.yml`.
- Contrôles de sortie : `schema_version`, présence des fichiers, durée/résolution lues, `gaps[]` documentés, `not_verified[]` explicite.
- F04 refuse un rendu si `frames/30 + 0,5 < durée audio` : plus jamais de MP4 de 5 s déclaré KEEP pour une voix de 43 s.

## Déboguer

- Lire `runs/<sid>/` de la frégate fautive avant de la relancer ; ne jamais écraser un jeton approuvé.
- Erreur de gate : `/statut` puis `/gate` ; ne pas relancer `/run` en boucle.
- Conflit de bot : vérifier `runs/state.json` et le nombre de runs actifs.
- Coût anormal : `/budget`, `/seuil` ; le coût réel est nul sur runners publics, seul le temps de job compte.
- Ne jamais inventer une valeur manquante : la consigner dans `gaps[]` et produire un rapport de blocage.

## Jobs distants

- Tout job est lancé dans GitHub Actions via `workflow_dispatch` (API GitHub depuis le Worker, ou `gh workflow run fleet.yml`).
- Rendu : Chromium + SwiftShader CPU, aucun GPU payant ; three.js, 1080×1920, 30 fps, H.264 `+faststart`, AAC, -14 LUFS.
- Prévisualisation : planche de 30 frames numérotées, `storyboard_<sid>.jpg` publié dans la Release.
- Final : variante 16:9 par recadrage (`crop=1080:608` puis `scale=1920:1080`), jamais par étirement ; liens Release envoyés par le bot.
- Captions : brûlées par F03 (3 mots, mot actif jaune) à partir des temps réels de `voice_<sid>.json`.
- Sorties : `runs/<sid>/` dans le dépôt pour les contrats, Release GitHub pour MP4/JPG.

## Interdits

- Aucun rendu, transcription, mixage ou génération de script sur le PC.
- Aucun token, clé ou secret en clair dans un fichier ou un message.
- Aucune histoire, nom, voix, image ou frame copiée d'une chaîne YouTube.
- Aucun lancement sans gate approuvé ; aucun `git push` sans bouton `perm:approve`.
- Aucune modification d'un jeton déjà approuvé ; on crée une nouvelle version.
- Aucun « livré » sans fichier lisible, durée et résolution vérifiées.
- Aucune commande non déclarée dans ce fichier.

## Permissions (à reporter dans `opencode.jsonc` quand on passera au code)

- `bash "gh workflow run *" = ask`, `bash "git push *" = ask`.
- `bash "rm -rf *" = deny`.
- `edit` sur `ops/**`, `edge/**`, `.opencode/**`, `RITES.md` = deny pour l'agent d'exécution.
- Bot : whitelist `TELEGRAM_ALLOWED_USER_ID` sur messages et callbacks.
