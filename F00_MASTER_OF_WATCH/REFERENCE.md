# F00 — REFERENCE

## Statut

`runs/state.json` : clés `busy` (bool), `gate` (`ouvert|valide`), `engine` (`github_actions`), `current` (`F01|F02|F03|F04`), `last_answer`.

Vocabulaire de réponse obligatoire : `running`, `started`, `gate_required`, `busy`, `done`, `error`, plus `attente` pour retry.

## Coût

Champ `spend` dans `runs/state.json` ; `/budget` lit la somme cumulée et le seuil. `/seuil N` écrit le seuil (`0` = alerte désactivée). Style MURUS : estimation `(seconds/3600) * price_per_hour * runners`.

## Verrou

Verrou `lock` dans `runs/state.json` avant tout traitement, pour éviter deux webhooks qui traitent le même update. Relâcher en fin de handler.

## Secrets

Secrets GitHub Actions `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USER_ID`, et secrets Cloudflare (`TELEGRAM_BOT_TOKEN`, `TG_WEBHOOK_SECRET`) pour le Worker. Jamais de littéral dans le code ni dans les réponses.

## Livrables

Release GitHub taguée `<sid>` pour les MP4 et les planches. Le bot envoie un lien `raw.githubusercontent.com` / Release, ou un `sendDocument` quand le fichier est petit.

## Watchdog

Si un redémarrage automatique est ajouté plus tard : endpoint token-gardé du Worker qui vérifie `gh run list --json` et relance via `gh workflow run fleet.yml`. Ne pas le mettre en place avant que le bot webhook soit stable.
