# archive/modal — code Modal abandonné (ne pas déployer)

Modal n'offre plus de crédits gratuits (décision utilisateur du 20/12/2026).
La flotte tourne désormais sur **GitHub Actions** (pipeline) + **Cloudflare Worker** (bot Telegram).

Ces fichiers sont conservés pour référence historique uniquement :

| Fichier | Remplacé par |
|---|---|
| `modal_bot_web.py`, `fleet_bot.py`, `fleet_commands.py`, `bot_state.py`, `modal_files.py` | `edge/worker.js` + `ops/fleet.py` |
| `check_token.py`, `setup_secrets.py`, `deploy_all.py` | secrets GitHub + `.github/workflows/deploy-edge.yml` |
| `f01_story.py` | `ops/story.py` |
| `f02_voice.py` | `ops/voice.py` |
| `f03_render.py` | `ops/render.py` |
| `f04_deliver.py` | `ops/deliver.py` |
| `roblox_assets.py` | `ops/assets.py` (pur Python, sans Modal) |

Aucun de ces fichiers n'est importé par le pipeline actif et aucun workflow ne les exécute.
