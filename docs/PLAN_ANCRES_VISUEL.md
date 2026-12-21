# Plan — réparer le placement, puis ajouter un juge visuel

Suite du « budget réaliste » : **4 appels d'ancres + 2 planches de contrôle = 6 appels par run, 0 €**.
Création d'un jeu d'ancres : ~6 appels, **une seule fois**, puis gelé.

Le plan ne touche pas `timeline.py` ni `voice.py` (hors sujet). Aucun dispatch sans accord explicite.

---

## État des lieux : le dernier test, traduit en défauts

| frame | ce que tu vois | cause dans le code |
|---|---|---|
| au lit | il **dort par terre**, on voit le **coin du lit** | `planActors()` renvoie `z = base.z + 0.02` pour tout plan intérieur → l'acteur est au centre de la pièce, au sol ; le lit est à ≈ 4,5 u ; `snapFeet()` **court-circuite le raycast** en pièce (`return base.z + 0.02`), donc il ne peut jamais monter sur le matelas |
| devant la maison | il **flotte** | ancre `house_front` à `y = 43,79` alors que `street_y = 48,56` (**−5,13 u**) ; et le raycast part de `+3` avec `far = 12`, donc le sol — situé **au-dessus** du départ — n'est jamais touché (`gap = None`) |
| dans la chambre / le salon | correct, de face, corps entier | — (sonde **OK**, écarts −0,04 et −0,01) |

Le défaut de méthode, celui qui a laissé passer le flottement : **la sonde valide une frame qu'elle n'a
pas mesurée**. `gap = None` doit être un échec bloquant, pas un « peut-être ».

---

## Lot 0 — les trois correctifs de placement (aucun appel réseau)

**But** : que les 4 frames soient justes **sans** modèle, et que la sonde ne puisse plus mentir.

- **A1 — le lit.** `planActors()` : pour les poses `lie` / `sleep` en `bedroom`, renvoyer le **dessus du
  matelas** (`base.x + 0.6`, `base.y − depth/2 + 2.0`, `base.z + 0.725`) au lieu du sol. La caméra du
  plan couché vise le lit, pas le point au sol.
- **A2 — les pieds.** `snapFeet()` : plus de court-circuit en pièce. En pièce, raycast **court** (2 u)
  sur `stageGroup` (sol + matelas) ; dehors, rayon depuis **+80** avec `far = 200`. Si **aucun** hit :
  `throw` — la frame échoue au lieu d'être validée avec la valeur d'entrée.
- **A3 — la hauteur des ancres.** `assets.py` : `house_front` et `green` convertissent `grass["top"]`
  dans l'échelle monde (celle de `street_y`). À défaut : ne plus stocker de hauteur du tout et laisser
  A2 la trouver.
- **A4 — la sonde bloque.** `planté = false`, `gap = None`, ou `|gap| > 0,10` → `all_ok = false` et la
  frame est **refusée** (plus de « REVOIR » décoratif).

**Fini quand** : 4/4 frames OK ; `gap` toujours **mesuré** (jamais `None`) ; lit : écart au matelas
`+0,725 ± 0,05` ; maison : `|gap| ≤ 0,05`.
**Coût** : 1 run de sonde.

---

## Lot 1 — le juge visuel, en critique seulement (+2 appels)

**But** : un oracle **indépendant** de mes hypothèses. Le juge ne place rien, il refuse.

- `ops/judge.py` : `judge_sheet(images, question) → [{case, ok, reason}]`. Réponse JSON stricte,
  température 0, 2 essais, **`reason` en français** (la phrase qui manque aujourd'hui : « il dort par
  terre, le lit est à droite »).
- Branché dans `run_probe()` : après les verdicts numériques, la **planche** part au juge (1 appel).
  Un désaccord géométrie ↔ vision ne se moyenne pas : **la géométrie est considérée cassée** et le run
  échoue.
- **Gel** : le verdict est écrit avec `hash(plan)`, `model`, `reason`. Même hash → zéro appel, jamais
  recalculé sans `--refresh` explicite. C'est ce qui garde la vidéo déterministe.

**Fini quand** : rejoué sur les 4 frames actuelles, le juge dit **« par terre »** pour le lit et
**« flotte »** pour la maison. C'est le test de non-régression de l'oracle : s'il ne les attrape pas,
il ne sert à rien.
**Coût** : 2 appels par run (planche de sonde + contrôle).

---

## Lot 2 — le scouteur d'ancres (≈ 6 appels, une fois)

**But** : arrêter de deviner les ancres par statistiques géométriques.

- 24 positions candidates × 3 distances de caméra = **72 vignettes** (90×160, ~0,3 s pièce, 30 s au
  total). Regroupées en **6 planches de 12 cases numérotées**.
- Une question **comparative** par planche : « sur quelle case l'acteur est-il debout sur le sol, de
  face, en entier, avec l'élément voulu visible ? » — choisir est le point fort du modèle, mesurer son
  point faible.
- Le gagnant est écrit dans `sets.json` (position, distance, lens, `chosen_by: model`, `hash`) et
  **n'est plus jamais recalculé**.

**Fini quand** : la même ancre, rejouée deux fois, donne la même frame (hash identique → même sortie).
**Coût** : ~6 appels, une fois.

---

## Lot 3 — clip de contrôle avant vidéo (facultatif, +1 appel)

3 frames réparties dans le rendu complet + 1 planche → 1 appel : « une frame vide ou sans acteur ? ».
Filet de sécurité avant de brûler 15 min de rendu.

---

## Ordre et critères de sortie

| lot | ce qu'il répare | appels | quand on passe au suivant |
|---|---|---|---|
| 0 | lit, flottement, sonde aveugle | 0 | 4/4 frames OK, `gap` mesuré partout |
| 1 | « ça a l'air bien » sans vérification | +2/run | le juge attrape les 2 défauts connus |
| 2 | les ancres devinées | ~6 une fois | même hash → même frame |
| 3 | une vidéo ratée découverte trop tard | +1/run | 0 frame vide sur 3 |

## Règles pour ne pas revenir en arrière

1. Un désaccord géométrie ↔ vision = **bug de la géométrie**, on ne moyenne pas.
2. Une sonde qui **ne mesure rien** échoue.
3. Une décision payante est **gelée par hash** ; `--refresh` est toujours explicite.
4. Une frame d'ancre est validée si **et seulement si** `planté` + `gap` dans les tolérances **+** juge
   OK. Deux sur trois ne suffisent pas.
5. Aucun dispatch sans accord.
