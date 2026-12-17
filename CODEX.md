# CODEX — convention de flotte

## Frégates

Une frégate = un dossier `F0X_NOM` avec une variante Gemini :

```
F0X_NOM/
├── SKILL.md                 # mission, règles bloquantes, séquence, sorties (Modal)
├── REFERENCE.md             # contrats et détails techniques
├── IN/ OUT/ CODEBASE/
└── nom-gemini/
    ├── SKILL.md             # même mission, exécutée dans le chat Gemini
    └── REFERENCE.md         # contrats, transfert vers Telegram, garde-fous
```

- Nom de dossier `F0X_NOM` en majuscules ; nom de skill lowercase-dashed.
- La variante `-gemini` ne lance jamais de job : elle produit du texte, du JSON ou du code que l'utilisateur transfère via Telegram (`/script`, `/audio`).
- Modal reste en retrait : exécution, alignement, rendu, gates et retry ; la variante Gemini utilise le compte Google de l'utilisateur, sans clé API.
- `SKILL.md` < 500 lignes ; le détail part dans `REFERENCE.md` ou `references/*.md`.
- `schema_version` dans tout fichier échangé.
- Une frégate ne lit que son `IN/`, n'écrit que son `OUT/`. Aucun échange direct entre frégates : tout passe par le gardien.
- Une seule frégate active à la fois. Le bot refuse `/run` si `busy`.

## Gate

`GATE_AFTER = F01`. Le bot présente les livrables avec `/gate`, puis `/oui` ou `/non`. Un second gate storyboard est imposé avant `F04`. Le bot n'exécute jamais deux frégates en même temps.

## Moteurs

`ENGINES = (modal,)` pour F03/F04 ; F01/F02 sont des tâches Modal CPU. Aucun moteur local, aucun suffixe de moteur dans le nom des skills.

## Vocabulaire de statut

`running | started | gate_required | busy | done | error`. Toute réponse du bot utilise ces mots, jamais de formulation libre pour l'état.

## Anti-redondance

Chaque capacité a un seul propriétaire. Si une technique existe déjà dans une autre flotte, on en fait une copie locale dans celle-ci ; aucun partage de skills entre mondes.

## Honnêteté

Tout manque de mesure va dans `gaps[]`, jamais dans un zéro inventé. Aucun fichier n'est déclaré livré sans lecture, durée et résolution vérifiées.

## Séparation FR / livrable

Les champs `fr_control` sont pour la revue humaine. Les champs `en_us` (ou les textes musicalisés) sont les seuls qui peuvent atteindre les pixels et les manifests.

## État actuel

Blueprint uniquement. Aucun dossier `IN/`, `OUT/`, `CODEBASE/` n'est encore rempli, aucun script n'est écrit.
