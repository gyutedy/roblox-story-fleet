# F00 — REFERENCE

## Statut

Dict Modal `roblox-config` : clés `busy` (bool), `gate` (`ouvert|valide`), `engine` (`modal`), `current` (`F01|F02|F03|F04`), `last_answer`.

Vocabulaire de réponse obligatoire : `running`, `started`, `gate_required`, `busy`, `done`, `error`.

## Coût

Dict `roblox-spend` ; `/budget` lit la somme cumulée et le seuil. `/seuil N` écrit le seuil (`0` = alerte désactivée). Style MURUS : estimation `(seconds/3600) * price_per_hour * containers`.

## Verrou

`modal.Dict.from_name("roblox-bot-lock", create_if_missing=True)` avant tout traitement, pour éviter deux webhooks qui traitent le même update. Relâcher en fin de handler.

## Secrets

`modal.Secret.from_name("roblox-telegram")` avec `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USER_ID`, `TG_WEBHOOK_SECRET`. Jamais de littéral dans le code ni dans les réponses.

## Livrables

Volume `roblox-media`. Le bot envoie un lien direct `GET /dl/<nom>` (pattern `modal_files.py` de MURUS), ou un `sendDocument` quand le fichier est petit.

## Watchdog

Si un redémarrage automatique est ajouté plus tard : endpoint Modal token-gardé qui vérifie `modal app list --json` et relance via `modal run --detach`. Ne pas le mettre en place avant que le bot webhook soit stable.
