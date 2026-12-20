# SETUP_TELEGRAM — activer le bot

Le bot est un Cloudflare Worker gratuit. Rien n'est opérationnel tant que le bot Telegram et les secrets GitHub/Cloudflare ne sont pas créés. Ne colle aucun token dans le chat.

## 1. BotFather (à faire de ton côté)

1. Ouvre Telegram, cherche `@BotFather`, envoie `/newbot`.
2. Choisis un nom, puis un username unique finissant par `bot`.
3. BotFather te donne un token `123456:AA...` — ne le colle pas dans ce chat.
4. Envoie `/setprivacy` à BotFather, choisis ton bot, puis `Disable` pour qu'il reçoive les messages.

## 2. Ton chat ID

- Ouvre `@userinfobot`, il te renvoie ton `Id` (un nombre). C'est `TELEGRAM_ALLOWED_USER_ID`.
- Le bot ignore tout autre chat.

## 3. Secrets GitHub

Dans `Settings → Secrets and variables → Actions` du repo :

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_ALLOWED_USER_ID`
- `GEMINI_API_KEY` (clé Google AI Studio / Hydrogen, déjà présente en local)
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `GITHUB_DISPATCH_TOKEN` : PAT avec `actions:write` et `contents:write`
- `TELEGRAM_WEBHOOK_SECRET`
- `REGISTER_SECRET`
- `EDGE_URL` : URL du Worker, renseignée après le premier déploiement

Aucune valeur n'est stockée dans le dépôt.

## 4. Déploiement

- Push sur `main` : `.github/workflows/fleet.yml` vérifie la syntaxe, `.github/workflows/deploy-edge.yml` déploie le Worker et tente d'enregistrer le webhook si `EDGE_URL` est défini.
- Sinon, appelle une seule fois `https://<ton-worker>.workers.dev/register?token=<REGISTER_SECRET>` depuis le navigateur.

## 5. Premier essai

```
/start
/langue en
/run F01 In this town, nobody is allowed to touch the ground
/gate
/oui
/run F02
```

La langue est **toujours redemandée** avant chaque F01 : `/langue en | fr | de`. Aucun job sur ton PC : tout tourne sur GitHub Actions. `/budget` affiche le coût, `/seuil 1` pose une alerte.
