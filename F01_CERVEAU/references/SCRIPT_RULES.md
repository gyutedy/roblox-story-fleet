# SCRIPT_RULES — contrôle automatique

Le gardien vérifie, avant de laisser passer `roblox.story.v1` :

- `schema_version == "roblox.story.v1"`.
- `rule` non vide et < 10 mots.
- `price_known_by_s <= 10`.
- `beats` entre 3 et 5 ; chaque beat a `visual`.
- `twist.shown_not_told == true`.
- `ending_question` non vide.
- `narration` non vide ; `jaw_drop_test` renseigné par l'humain.
- Aucune suite de **5 mots** identique à un échantillon : chaque `CHECK` ligne est corrigée avant livraison.
- `gaps[]` documenté ; `verdict` explicite (`KEEP` ou `REJECT`).

En cas d'échec : produire un **rapport de blocage** avec la liste des motifs. Ne jamais inventer une valeur pour faire passer le contrôle.
