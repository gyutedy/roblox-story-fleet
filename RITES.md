# RITES — Roblox Story Fleet

## Projet

`roblox-story-fleet` — shorts Roblox « In this town / In this world » pilotés depuis Telegram, exécutés dans Modal. Le PC ne fait qu'envoyer des commandes et lire les résultats.

## Installer

- Déployer le bot webhook Modal : `modal deploy F00_MASTER_OF_WATCH/CODEBASE/modal_bot_web.py`.
- Enregistrer le webhook Telegram une seule fois via `register_webhook`.
- Secrets Modal : `roblox-telegram` (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USER_ID`), `roblox-llm` si un fournisseur est utilisé pour l'écriture.
- Volumes Modal : `roblox-stories` (scripts et contrats), `roblox-media` (audio, frames, MP4), `roblox-spend` (Dict), `roblox-bot-lock` (Dict).
- Un seul token Telegram pour ce projet. Un deuxième bot sur le même token provoque des conflits de polling.

## Lancer

```
/start | /aide              aide et liste des commandes
/run F01                    titres + script (10 titres → choix → script → CHECK)
/gate                       présente les livrables à valider
/oui                        valide le gate courant, débloque la frégate suivante
/non                        refuse, retour à l'étape précédente
/transcris <url>            alias de /run F02 avec une voix existante
/run F03                    storyboard (planches) sur GPU Modal
/run F04                    rendu final + QA + livraison
/statut                     état : frégate, gate, busy, dernière réponse
/budget                     coût Modal cumulé + seuil
/seuil N                    alerte budget (N=0 désactive)
/abort                      arrêt du job courant
/deploy                     redéploiement de la flotte (approval requis)
```

Toute commande `/run` refuse de démarrer si une autre frégate est `busy` ou si le gate requis n'est pas `valide`.

## Tester

- `/statut` après chaque commande : doit répondre avec un vocabulaire strict `running | started | gate_required | busy | done | error`.
- Vérifier qu'aucun conteneur ne tourne au repos (`min_containers=0`).
- Avant chaque rendu : une planche de 8–12 stills est envoyée dans le chat ; le rendu complet n'est lancé qu'après `/oui`.
- Contrôles automatiques : `schema_version`, présence des fichiers, durée/résolution lues, `gaps[]` non vides documentés.

## Déboguer

- Lire `OUT/` de la frégate fautive avant de la relancer ; ne jamais écraser un jeton approuvé.
- Erreur de gate : `/statut` puis `/gate` ; ne pas relancer `/run` en boucle.
- Conflit de bot : vérifier `roblox-bot-lock` et le nombre de conteneurs webhook.
- Coût anormal : `/budget`, `/seuil`, puis réduire la résolution de prévisualisation (360×640) avant tout rendu 1080×1920.
- Ne jamais inventer une valeur manquante : la consigner dans `gaps[]` et produire un rapport de blocage.

## Jobs distants

- Tout job est lancé dans Modal via webhook ou `modal run --detach`. Le `--detach` est obligatoire : sans lui, la fin du client local tue l'app.
- GPU : T4 pour `F03_FULGUR` ; CPU pour F00/F01/F02/F04.
- Prévisualisation : Chromium 360×640, `starmap` parallèle, planches de 30 frames numérotées.
- Final : 1080×1920, 30 fps, H.264 `+faststart`, AAC, -14 LUFS ; variante 16:9 depuis le même plan.
- Sorties sur Volume `roblox-media`, liens directs envoyés par le bot.

## Interdits

- Aucun rendu, transcription, mixage ou génération de script sur le PC.
- Aucun token, clé ou secret en clair dans un fichier ou un message.
- Aucune histoire, nom, voix, image ou frame copiée d'une chaîne YouTube.
- Aucun lancement sans gate approuvé ; aucun `modal run` / `git push` sans bouton `perm:approve`.
- Aucune modification d'un jeton déjà approuvé ; on crée une nouvelle version.
- Aucun « livré » sans fichier lisible, durée et résolution vérifiées.
- Aucune commande non déclarée dans ce fichier.

## Permissions (à reporter dans `opencode.jsonc` quand on passera au code)

- `bash "modal run *" = ask`, `bash "git push *" = ask`, `bash "gh workflow run *" = ask`.
- `bash "rm -rf *" = deny`.
- `edit` sur `ops/**`, `.opencode/**`, `RITES.md` = deny pour l'agent d'exécution.
- Bot : whitelist `TELEGRAM_ALLOWED_USER_ID` sur messages et callbacks.
