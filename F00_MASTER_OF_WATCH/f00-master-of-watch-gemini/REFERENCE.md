# F00 Gemini — REFERENCE

## Commandes

`/start`, `/aide`, `/run F01 <règle>`, `/run F02`, `/run F03`, `/run F04`, `/gate`, `/oui`, `/non`, `/statut`, `/budget`, `/seuil N`, `/abort`, `/langue en|fr|de` sont actifs. `/script`, `/audio` et `/align` sont **prévus** pour le pont Gemini : ils ne sont pas encore câblés dans le bot.

## Gates

- `GATE_AFTER = F01` : script lu et accepté avant F02.
- Gate storyboard avant F04.
- `/oui` = `valide`, `/non` = `ouvert`.

## Statut

Vocabulaire strict : `running`, `attente`, `gate_required`, `busy`, `done`, `error`. En `attente`, la réponse affiche `Tentative : n` et `Prochain essai : X s` ; le retry est géré par Modal, pas par Gemini.

## Bloquants

- Pas de langue → F01 refuse.
- Pas de `story_id` → F02/F03/F04 refusent.
- `busy: true` → toute autre frégate refuse.

## Règle de traduction

Une intention = une commande. Ne jamais proposer deux `/run` en même temps.
