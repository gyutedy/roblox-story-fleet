# Plan — proportions dérivées de l'acteur

Objectif : **plus aucun nombre écrit en dur pour un objet ou une caméra.** Tout est un multiple de la
taille du personnage, mesurée une fois. Deux runs maximum. Zéro appel d'API en plus.

---

## Le principe

Une seule constante de vérité : `CHAR.height` (≈ 3,4 unités, à mesurer, avec repli à 3,4).
Chaque objet du décor et chaque distance de caméra s'écrit `prop(n) = n × CHAR.height`.

**Preuve que la formule est la bonne** — les deux frames actuellement correctes la confirment :

| actuel (en dur) | ÷ 3,4 | multiple |
|---|---|---|
| pièce 15 × 13 × 6,6 | 4,41 × 3,82 × 1,94 | 4,4 × 3,8 × 1,95 |
| caméra debout à 7,8 de la tête | 2,29 | **2,3** |
| caméra debout à +0,5 au-dessus des pieds | 0,15 | 0,15 |
| lit 3,2 × 2,2 (matelas 0,725) | 0,94 × 0,65 → **trop court** | doit être **1,35 × 0,85** |

Donc la table dérivée **reproduit** chambre et salon à l'identique (aucun risque de régression) et ne
change qu'une chose : le lit, qui passe de 0,94 à 1,35 hauteur de personnage.

---

## Étape 1 — la table (une fonction, zéro nombre magique ailleurs)

```
prop(n) = n × CHAR.height
```

| objet | multiple | à h = 3,4 |
|---|---|---|
| sol (épaisseur) | 0,02 | 0,07 |
| mur (épaisseur) | 0,07 | 0,24 |
| plafond | 1,95 | 6,63 |
| pièce (large × profondeur) | 4,4 × 3,8 | 14,96 × 12,92 |
| **lit — longueur** | **1,35** | **4,59** |
| **lit — largeur** | **0,85** | **2,89** |
| **lit — dessus du matelas** | **0,25** | **0,85** |
| oreiller (longueur × largeur) | 0,32 × 0,55 | 1,09 × 1,87 |
| canapé (large), table, tapis | 0,95 / 0,5 / 1,3 | 3,23 / 1,70 / 4,42 |

`buildRoom()` n'utilise plus que `prop()`. Aucune constante brute ne doit rester pour un meuble.

## Étape 2 — le lit et la pose « il dort »

1. Le lit est bâti **à partir de `prop()`**, oreiller à l'extrémité « tête », à `lit_tête = base.x − 0,4 × h`.
2. L'acteur allongé n'est plus centré sur le matelas : son **corps** est placé pour que sa **tête**
   tombe au centre de l'oreiller. Concrètement, centre du corps =
   `oreiller + (0,5 × h vers le pied du lit)`, hauteur = `dessus matelas + 0,13 × h` (demi-épaisseur).
3. Pose : allongé **sur le dos** (`rotation.x = π/2`, déjà en place), pieds vers le pied du lit.

**Le contrôle devient géométrique, pas esthétique** : `headOnPillow` = la position de la tête
(centre du corps + `0,5 × h` vers l'oreiller) doit tomber dans l'empreinte de l'oreiller, tolérance
`0,1 × h`. La sonde le renvoie en booléen.

## Étape 3 — les caméras, elles aussi en multiples

| plan | distance | hauteur | objectif |
|---|---|---|---|
| debout (pièce) | 2,3 × h | pieds + 0,15 × h | 32 |
| debout (extérieur, ancré) | 2,3 × h | pieds + 0,15 × h | 36 |
| **couché** | 1,5 × h **dans l'axe du lit** (depuis le pied) | matelas + 0,65 × h | **24** |

Deux garde-fous sur la caméra de secours (celle qui fait le tour quand la vue est masquée) :

- les candidats sont triés **par distance croissante à l'acteur** — le plus proche non masqué gagne ;
- la distance n'a pas le droit de dépasser **1,25 ×** la distance nominale, sinon on garde le poste
  masqué en le déclarant (`camBlocked: true`) au lieu de livrer un acteur minuscule ;
- la caméra ne descend jamais **sous les pieds + 0,05** (plus de caméra enterrée).

## Étape 4 — la sonde rend les proportions visibles (0 appel en plus)

Chaque entrée de sonde gagne : `charHeight`, `roomRatio`, `bedRatio`, `headOnPillow`, `camDist`,
`camHeight`, `camBlocked`. Le verdict ajoute deux conditions :

- plan couché : `headOnPillow == true` ;
- tous : `0,85 ≤ camDist / distance_nominale ≤ 1,25`.

Le juge visuel garde ses 5 faits et **un fait de plus, réservé au plan couché** : « la tête est-elle
sur l'oreiller ? » — même appel, un champ de plus, donc même coût.

## Étape 5 — vérification

1. `ops/selftest.py` : plus aucune constante brute dans `buildRoom()`, table `prop()` présente,
   `headOnPillow` testé sur deux positions fixes (centré → faux, tête sur l'oreiller → vrai).
2. **Run A** : les 4 frames. Lecture du tableau (voir plus bas). Si 4/4 OK → fini.
3. **Run B** : seulement si un cadrage est encore faux, avec le seul paramètre concerné.

**Fini quand** : 4/4 `OK`, juge d'accord sur les 4, `headOnPillow = true`,
`camDist / nominal ∈ [0,85 ; 1,25]`, et `charHeight` affichée dans le rapport.

## Le garde-fou qui manque aujourd'hui

Je casse une chose en réparant l'autre (le plafond a cassé la mesure des pieds, la mesure a cassé le
sol). Deux protections :

- la mesure de `CHAR.height` **ne modifie rien d'autre** : plus de `setFromObject` qui salit l'état,
  mesure sur la boîte locale du modèle, contrôle de vraisemblance (`2,0 < h < 6,0`, sinon repli 3,4
  et `char_measured: false`) ;
- le rapport de sonde sort un **tableau comparable** à chaque run :
  `frame | gap pieds | hauteur | camDist | headOnPillow | verdict | juge`
  avec, pour chaque ligne, la valeur du run précédent. Une régression saute aux yeux au lieu d'être
  découverte trois runs plus tard.

## Coût

- API : **0 appel en plus** (le juge tourne déjà : 1 appel par sonde).
- Runs : **2**. Durée ~6 min chacun.
- Aucune modification de `timeline.py`, `voice.py`, `story.py`.

## Risques identifiés

| risque | parade |
|---|---|
| la mesure de la taille casse l'état (déjà arrivé) | mesure isolée + plage de vraisemblance + repli 3,4 |
| changer la pièce dérègle les 2 frames OK | la table reproduit exactement 15×13×6,6 et 2,3×h : c'est vérifié avant |
| un corps allongé ne tient pas en 9:16 | cadrage depuis le pied du lit (raccourci), objectif 24 mm ; c'est aussi ce que font les vrais shorts |
| la caméra de secours repart trop loin | tri par distance + plafond 1,25× + `camBlocked` déclaré |
