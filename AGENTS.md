# Roblox Story Fleet — règles permanentes

Ce projet produit des shorts Roblox « In this town / In this world » originals.

## Règles bloquantes

- Le PC est une télécommande. Aucune génération, voix, rendu ou mixage ne tourne localement.
- Tout s'exécute dans GitHub Actions via `.github/workflows/fleet.yml` ; le bot Telegram est un Cloudflare Worker dans `edge/`.
- La langue est **toujours demandée avant chaque F01** : `en | fr | de`. Jamais de langue par défaut.
- F01 ne produit que `story_<id>.json` ; F02 produit la voix et le plan de plans ; F03/F04 produisent le rendu et la livraison.
- Un gate humain `/oui` est obligatoire après F01 et avant F04. Une seule frégate à la fois.
- Aucune histoire, aucun nom, aucune voix ni image copiée d'une chaîne YouTube.
- Contrats versionnés (`schema_version`) ; `gaps[]` documentés ; aucun chiffre inventé.
- Les visages Roblox sont acceptés par décision utilisateur ; le reste est généré en code (three.js).

## Interface

Telegram pilote l'exécution : `/langue`, `/run F01 <règle>`, `/titre N`, `/run F02`..`F04`, `/gate`, `/oui`, `/non`, `/statut`, `/budget`. Antigravity peut utiliser Hydrogen avec son propre compte pour écrire ou améliorer les règles et les scripts, sans toucher aux secrets.

## Références

Lire `BLUEPRINT.md`, `CODEX.md`, `RITES.md`, `CONTRACTS.md` et `SETUP_TELEGRAM.md` à la racine avant toute action.
