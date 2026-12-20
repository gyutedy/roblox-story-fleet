# F00 — déploiement du bot Telegram

Le bot est un webhook Cloudflare Worker (`edge/worker.js`) : zéro conteneur au repos. Le PC ne fait que lancer le déploiement via `.github/workflows/deploy-edge.yml`, jamais un job.

Avant toute chose : `../../SETUP_TELEGRAM.md` (BotFather, chat ID, création des secrets). Tant que `TELEGRAM_BOT_TOKEN` n'est pas renseigné dans les secrets GitHub Actions/Cloudflare, le code est en place mais le bot ne répond pas.

## Secrets

- GitHub Actions : `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USER_ID`, `GEMINI_API_KEY`. Aucune clé NVIDIA requise.
- Cloudflare Worker : secrets Cloudflare (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` optionnel, stocké dans `runs/state.json`).

## État et livrables

- `runs/state.json` : `busy`, `gate`, `current`, `tg_webhook_secret`, `status`, `spend`, `lock`.
- Contrats dans `runs/<sid>/` ; MP4 et planches dans une Release GitHub taguée `<sid>`.

## Déploiement

Déploiement via les workflows GitHub Actions :

```
gh workflow run deploy-edge.yml
```

`.github/workflows/deploy-edge.yml` déploie le Worker Cloudflare ; `.github/workflows/fleet.yml` (`workflow_dispatch`) exécute les frégates. Le webhook Telegram est enregistré une seule fois.

## Commandes

`/start`, `/aide`, `/run F01 <règle>`, `/run F02`, `/run F03`, `/run F04`, `/gate`, `/oui`, `/non`, `/statut`, `/budget`, `/seuil N`, `/abort`, `/deploy`, `/langue fr|en`.

## Règle

Aucune génération, voix, rendu ou mixage sur le PC. Le bot répond avec des états `running | started | gate_required | busy | done | error` (plus `attente` pour retry) et des liens Release GitHub.
