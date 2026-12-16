# SETUP_TELEGRAM — activer le bot

Le code du bot est écrit, mais **rien n'est opérationnel** tant que tu n'as pas créé le bot chez BotFather et mis ses identifiants dans un secret Modal. Je n'ai aucun token Telegram et aucun chat ID ; je ne peux pas les inventer.

## 1. BotFather (à faire de ton côté)

1. Ouvre Telegram, cherche `@BotFather`, envoie `/newbot`.
2. Choisis un nom, puis un username unique finissant par `bot`.
3. BotFather te donne un token `123456:AA...` — **ne le colle pas dans ce chat**.
4. Envoie `/setprivacy` à BotFather, choisis ton bot, puis `Disable` pour qu'il reçoive les messages.

## 2. Ton chat ID

- Ouvre `@userinfobot`, il te renvoie ton `Id` (un nombre). C'est `TELEGRAM_ALLOWED_USER_ID`.
- Le bot ignore tout autre chat.

## 3. Secrets Modal (à créer depuis un shell autorisé, jamais dans le chat)

Sans écrire les valeurs dans un fichier :

```
setx TELEGRAM_BOT_TOKEN "<token de BotFather>"
setx TELEGRAM_ALLOWED_USER_ID "<ton id Telegram>"
setx GEMINI_API_KEY "<ta clé Google AI Studio>"
setx NVIDIA_API_KEY "<ta clé NVIDIA NIM>"
python F00_MASTER_OF_WATCH\CODEBASE\setup_secrets.py
```

Le script lit les variables d'environnement et crée `roblox-telegram`, `roblox-llm` (TTS Gemini) et `roblox-nim` (Kimi pour F01). Aucune valeur n'est stockée dans le dépôt.

## 4. Déploiement

```
python F00_MASTER_OF_WATCH\CODEBASE\deploy_all.py
```

Le script déploie les six apps Modal et pose le webhook Telegram via `register_webhook`. Vérifie avec `/start` dans le chat du bot, puis `/statut`.

## 5. Premier essai

```
/start
/langue en
/run F01 In this town, nobody is allowed to touch the ground
/gate
/oui
/run F02
```

La langue est **toujours redemandée** avant chaque F01 : `/langue en | fr | de`. Aucun job sur ton PC : tout tourne dans Modal. `/budget` affiche le coût, `/seuil 1` pose une alerte.
