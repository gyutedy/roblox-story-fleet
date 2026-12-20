# RITES — Roblox Story Fleet

## Projet

`roblox-story-fleet` — shorts Roblox « In this town / In this world » pilotés depuis Telegram, exécutés sur GitHub Actions. Le PC ne fait qu'envoyer des commandes et lire les résultats.

## Installer

- Le workflow `.github/workflows/fleet.yml` est actif sur `workflow_dispatch` ; le repo public rend les runners standard gratuits.
- Le bot Telegram est le Cloudflare Worker `edge/worker.js`, déployé par `.github/workflows/deploy-edge.yml`.
- Secrets GitHub : `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USER_ID`, `GEMINI_API_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `GITHUB_DISPATCH_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `REGISTER_SECRET`, `EDGE_URL`. Aucune clé NVIDIA requise : le fallback NIM est désactivé.
- `GITHUB_DISPATCH_TOKEN` est un PAT avec `actions:write` et `contents:write`, stocké uniquement comme secret Cloudflare `GITHUB_TOKEN`.
- Enregistrer le webhook Telegram une seule fois via `GET <worker>/register?token=<REGISTER_SECRET>`.
- Un seul token Telegram pour ce projet. Un deuxième bot sur le même token provoque des conflits.

## Lancer

```
/start | /aide              aide et liste des commandes
/run F01                    titres + script (10 titres → choix → script → CHECK)
/gate                       présente les livrables à valider
/oui                        valide le gate courant, débloque la frégate suivante
/non                        refuse, retour à l'étape précédente
/transcris <url>            alias de /run F02 avec une voix existante
/run F03                    storyboard (planches) sur GitHub Actions
/run F04                    rendu final + QA + livraison
/statut                     état : frégate, gate, busy, dernière réponse
/budget                     coût GitHub Actions cumulé + seuil
/seuil N                    alerte budget (N=0 désactive)
/abort                      arrêt du job courant
/deploy                     redéploiement de la flotte (approval requis)
```

Toute commande `/run` refuse de démarrer si une autre frégate est `busy` ou si le gate requis n'est pas `valide`.

## Tester

- `/statut` après chaque commande : doit répondre avec un vocabulaire strict `running | started | gate_required | busy | done | error`.
- Vérifier qu'aucun job ne tourne quand `runs/state.json` indique `busy: false`.
- Avant chaque rendu : une planche de 8–12 stills est envoyée dans le chat ; le rendu complet n'est lancé qu'après `/oui`.
- Contrôles automatiques : `schema_version`, présence des fichiers, durée/résolution lues, `gaps[]` non vides documentés.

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
- Final : variante 16:9 depuis le même plan, liens Release envoyés par le bot.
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
