---
name: f00-master-of-watch
description: Contrôle Telegram de la flotte Roblox Story Fleet. Utiliser pour /run F01..F04, /gate, /oui, /non, /statut, /budget, /abort, /deploy. Tout tourne dans Modal ; le PC est une télécommande. Ne génère ni histoire ni vidéo.
---

# F00 — Master of Watch

## Mission

Unique point de commande. Reçoit les messages Telegram, applique la whitelist, valide les rites, aiguille vers une seule frégate à la fois, tient les gates, rapporte le statut et le budget, et envoie les livrables.

## Règles bloquantes

- Webhook Modal, `min_containers=0` : aucun conteneur au repos.
- Whitelist stricte sur `chat_id` ET sur les callbacks.
- Un seul token Telegram pour ce projet ; verrou `modal.Dict` `roblox-bot-lock`.
- `/run` refusé si `busy` ou si le gate n'est pas `valide`.
- `modal run`, `git push`, `gh workflow run` derrière `perm:approve:<id>` / `perm:deny:<id>`.
- Aucun secret en clair ; `modal.Secret.from_name("roblox-telegram")`.
- Aucune commande hors `RITES.md`.

## Commandes

| Commande | Action | Gate |
|---|---|---|
| `/start`, `/aide` | aide + rappel des rites | — |
| `/run F01` | titres + script | — |
| `/run F02` | voix EN/FR/DE + alignement | F01 validé |
| `/run F03` | storyboard planches GPU | F02 validé |
| `/run F04` | rendu final + QA + livraison | storyboard validé |
| `/gate` | présente les livrables à valider | — |
| `/oui`, `/non` | valide / refuse le gate courant | — |
| `/statut` | `running\|started\|gate_required\|busy\|done\|error` | — |
| `/budget` | coût cumulé + seuil | — |
| `/seuil N` | alerte budget, `0` désactive | — |
| `/abort` | arrêt du job courant | — |
| `/deploy` | redéploiement | approval |
| texte libre | transféré à la frégate courante | — |

## Séquence

1. Vérifier l'en-tête `x-telegram-bot-api-secret-token`.
2. Vérifier `chat_id == TELEGRAM_ALLOWED_USER_ID`.
3. Parser la commande ; commande inconnue → message court, aucun job.
4. Lire `busy`, `gate`, `engine` dans le Dict de config.
5. Si gate requis absent → répondre `gate_required` et s'arrêter.
6. Lancer la frégate dans un job Modal détaché ; répondre `started`.
7. Écrire `running` puis `done` ou `error` dans le Dict de statut.
8. Envoyer les livrables : texte tronqué à 3900 caractères, fichiers via liens Volume.

## Références

- `REFERENCE.md` — vocabulaire de statut, Dict, secrets, watch dog.
- `../../RITES.md` — commandes déclarées et interdits.
- `../CONTRACTS.md` — schémas à valider avant chaque passage.
