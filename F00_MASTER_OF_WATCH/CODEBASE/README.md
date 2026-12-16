# F00 — déploiement du bot Telegram

Le bot est un webhook Modal : zéro conteneur au repos. Le PC ne fait que lancer le déploiement, jamais un job.

Avant toute chose : `../../SETUP_TELEGRAM.md` (BotFather, chat ID, création des secrets). Tant que le secret `roblox-telegram` n'existe pas, le code est en place mais le bot ne répond pas.

## Secrets Modal

- `roblox-telegram` : `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USER_ID`, `TELEGRAM_WEBHOOK_SECRET` (optionnel, généré et stocké dans `roblox-config`).
- `roblox-llm` : `GEMINI_API_KEY`, `GEMINI_MODEL` (optionnel), `GEMINI_TTS_MODEL` (optionnel).

## Volumes et Dicts

- Volumes : `roblox-stories`, `roblox-media`, `roblox-files`.
- Dicts : `roblox-config` (`busy`, `gate`, `current`, `tg_webhook_secret`, `status`), `roblox-spend`, `roblox-botstate`, `roblox-bot-lock`.

## Déploiement

Depuis un shell où `modal` est authentifié :

```
python F00_MASTER_OF_WATCH/CODEBASE/deploy_all.py
```

Le script déploie le bot, le serveur de fichiers et les quatre frégates, puis pose le webhook Telegram via `register_webhook`.

## Commandes

`/start`, `/aide`, `/run F01 <règle>`, `/run F02`, `/run F03`, `/run F04`, `/gate`, `/oui`, `/non`, `/statut`, `/budget`, `/seuil N`, `/abort`, `/deploy`, `/langue fr|en`.

## Règle

Aucune génération, voix, rendu ou mixage sur le PC. Le bot répond avec des états `running | started | gate_required | busy | done | error` et des liens Volume.
