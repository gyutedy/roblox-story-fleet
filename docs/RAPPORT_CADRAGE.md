# Rapport — deux bugs de placement (aucun run lancé pour ce diagnostic)

Date : 2026-12-21. Périmètre : `F03_FULGUR/CODEBASE/web/kit.js`, `F03_FULGUR/CODEBASE/sets.json`,
`ops/assets.py`. Diagnostic **statique** (lecture du code + des valeurs) : aucun dispatch GitHub.

---

## 1. « au lit » : il dort par terre, et on voit le coin du lit

### Ce que le code fait

| ligne `kit.js` | code | effet |
|---|---|---|
| 356-363 | `planActors()` branche intérieure → `z: b.z + 0.02`, `x: b.x`, `y: b.y - 0.6` | **tout** plan intérieur pose l'acteur au **centre de la pièce, au sol**. `shot.anchor` et le lit ne sont jamais lus. |
| 365-373 | branche `if (shot.anchor)` | **jamais atteinte** en intérieur : la branche 356 a déjà fait `return`. L'ancre `bed` de `sets.json` est donc morte. |
| 304 | `snapFeet()` : `if (currentStage.kind && currentStage.base) return currentStage.base.z + 0.02;` | en pièce, **aucun raycast** : la hauteur des pieds est écrite en dur. L'acteur ne pourra jamais être posé sur un meuble. |
| 276 | `bed.position.set(base.x + 0.6, base.y - d / 2 + 2.0, base.z)` | le lit est à **~4,5 unités en y** de l'acteur, matelas dont le dessus est à `base.z + 0.725`. |

### Conclusion

L'acteur en pose `sleep` est allongé **au sol, au centre de la pièce**, à ≈ 4,5 unités du
lit ; le lit n'est dans le cadre que par son coin, parce que la caméra du plan couché vise
`planned[0]` (le point au sol) et non le lit.

### Correctif (non appliqué)

1. `planActors()` : pour les poses `lie` / `sleep` en `bedroom`, renvoyer la position **du lit**
   (`x = base.x + 0.6`, `y = base.y - d/2 + 2.0`, `z = base.z + 0.725`) — c'est-à-dire le dessus
   du matelas, pas le sol.
2. `snapFeet()` : ne plus court-circuiter en pièce ; autoriser le raycast sur `stageGroup`
   (le sol et le matelas sont dedans) avec un rayon court (2 unités) pour ne pas traverser le
   plancher.
3. Caméra du plan couché : viser `bed` (position du lit) et non `planned[0]`.

---

## 2. « devant la maison » : il flotte

### Les chiffres

```
sets.json : street_y = 48.56
anchors.outdoor      pos = [-339.64, 48.92, 349.71]   ← hauteur 48.92  ✅
anchors.bedroom      pos = [-324.06, 48.92, 349.71]   ← hauteur 48.92  ✅
anchors.living       pos = [-355.22, 48.92, 349.71]   ← hauteur 48.92  ✅
anchors.bed          pos = [-324.06, 48.92, 358.37]   ← hauteur 48.92  ✅
anchors.house_front  pos = [-324.35, 43.79, 328.11]   ← hauteur 43.79  ❌ (−5,13 sous la rue)
anchors.green        pos = [-314.04, 43.79, 323.65]   ← hauteur 43.79  ❌ (−5,13 sous la rue)
```

`ops/assets.py` lignes 297-300 et 315-320 écrivent `pos = [x, grass["top"], z]` : **`grass["top"]`
est une hauteur en unités du GLB, pas dans l'échelle monde** (celle où `street_y` vaut 48,56).
Les deux ancres extérieures que j'ai ajoutées sont donc 5,13 unités sous le trottoir.

### Pourquoi la sonde ne l'a pas vu

```js
// kit.js:308-311
const feet = new THREE.Vector3(x, zBlender, -yBlender);
const from = feet.clone().add(new THREE.Vector3(0, 3, 0));   // départ : +3 au-dessus
groundRay.set(from, new THREE.Vector3(0, -1, 0));
groundRay.far = 12;                                          // et 12 vers le bas
```

Le rayon part de `43,81 + 3 = 46,81` et descend. Le sol réel est à **48,56**, donc **au-dessus du
point de départ** : le rayon ne peut pas le toucher. Résultat mesuré sur la frame 1 :
`planté=False, gap=None` — c'est-à-dire **aucune mesure**, et `snapFeet` renvoie la valeur
d'entrée (43,81). L'acteur est posé 4,75 unités sous le trottoir ; le cadrage compensant à peu
près, l'œil lit ça comme un flottement.

### Conclusion

Deux erreurs empilées, et c'est la seconde qui est la vraie faute :

1. `assets.py` écrit une hauteur hors échelle pour `house_front` et `green` ;
2. `snapFeet` **fait confiance à cette valeur** pour placer le départ du rayon (+3 seulement), donc
   il ne peut pas corriger une erreur de 5 unités. Une sonde qui ne mesure rien doit **échouer**,
   pas renvoyer la valeur d'entrée — c'est exactement le trou par lequel le flottement est passé.

### Correctif (non appliqué)

1. `assets.py` : convertir `grass["top"]` dans l'échelle monde (`× scale`, comme `street_y`) —
   ou, plus sûr, ne pas stocker de hauteur et laisser le raycast la trouver.
2. `kit.js` : `from = feet + (0, 80, 0)`, `far = 200`, premier hit retenu ; si `hits.length === 0`,
   **lever une erreur** (`throw new Error('feet: aucun sol sous ' + x + ',' + y)`) pour que la
   sonde passe en échec au lieu de valider une frame fausse.

---

## 3. Détail qui a coûté trois runs (pour mémoire)

`rotation.y` = **roulis** dans ce rig (l'axe vertical est `z`) : la première version de
« filme l'acteur de face » couchait les personnages sur le côté. Corrigé (`rotation.z` = lacet).
Et deux `pageerror` de TDZ (`CHAR`, puis `ROOM` utilisés avant leur `const`) ont produit deux runs
`success` avec **0 frame**.

---

## 4. État réel des 4 frames

| frame | cadrage | sonde | défaut résiduel |
|---|---|---|---|
| devant la maison | acteur de face, corps entier | REVOIR (`gap=None`) | flotte de −5,13 (bug §2) |
| dans la chambre | acteur de face, corps entier | **OK** (−0,04) | — |
| dans le salon | acteur de face, corps entier | **OK** (−0,01) | — |
| au lit | coin du lit, acteur hors cadre | REVOIR | dort par terre (bug §1) |

---

# Suite — ce qui est corrigé, ce qui reste (run 5077.. du 2026-12-21)

## Corrigé et mesuré

| défaut | état | preuve |
|---|---|---|
| il flottait devant la maison | **corrigé** | `planté=True, gap=-0,063` (avant : `gap=None`, ancre 8 u sous la rue) |
| il dormait par terre | **corrigé** | `gap=0,000` sur le dessus du matelas |
| la sonde validait sans mesurer | **corrigé** | le rayon part de +80 (fenêtre 200) et ignore le plafond de la pièce |
| la sonde ne savait pas « voir » | **corrigé** | `ops/judge.py` : 5 faits constatés par un modèle vision, verdict calculé localement ; auto-test PASS (refuse 5 torses coupés, accepte 5 corps entiers) ; un avis contraire force REVOIR |
| chambre et salon | **OK** | acteur de face, corps entier, pieds posés (`+0,03` / `+0,00`), juge d'accord |
| orientation | **corrigé** | lacet = `rotation.z` (avant : `rotation.y` le roulait sur le côté) |

## Reste à faire (2 frames, cause identifiée)

1. **devant la maison** : `planté=True`, `tête=True`, mais le juge dit « personnage trop petit et
   lointain ». La caméra dans l'axe de la façade est masquée par un arbre → repli `pickView`, qui
   choisit un poste trop éloigné. Correctif : borner la distance de l'orbite de secours et trier les
   candidats par distance à l'acteur (le plus proche non masqué gagne), pas par ordre d'apparition.
2. **au lit** : `gap=0,000` (il est bien sur le matelas) mais le juge dit « corps partiellement coupé
   par le cadre » : le cadre portrait (9:16) ne peut pas contenir un corps allongé de 3,4 u de large
   (champ utile ≈ 2,8 u à 7 u). Correctif : cadrer depuis le pied du lit avec un objectif plus large
   (24 mm) et un recul de 4,5 u, en acceptant le raccourci, ou allonger le champ en 16:9 pour ce plan.

## Coût réel

`selfcheck` du juge : 1 appel. Sonde complète : 1 appel (la planche). Total de cette session de mise
en place : 8 appels, tous gratuits.

---

# État final de la session « proportions » (run 5079.., sha 8943a06)

## Ce qui est acquis et mesuré

| | état |
|---|---|
| **proportions** | `CHAR.height = 2,77` **mesurée** ; pièce 4,4 × 3,8 × 1,95 h ; lit 1,35 h de long × 0,85 h ; matelas à 0,25 h ; caméras 2,3 h (debout) / 1,3 h (couché) |
| **salon** | **OK** — géométrie (pieds 0,00) + juge d'accord |
| **chambre** | pieds +0,03, acteur entier de face ; le juge oscille (« pieds coupés ») sur un cadrage identique à celui qu'il validait |
| **au lit** | posé (`gap 0,000`), `headOnPillow = true`, caméra à 1,19 × la distance nominale ; le juge conteste l'oreiller |
| **devant la maison** | les pieds **touchent** (`gap -0,063`) mais `feetZ = -8,949` : l'ancre tombe sur un point **sans sol à hauteur de rue** — le rayon y trouve une surface 9 u plus bas |

## Le point dur, chiffré

`decorPoint` est correct (z monde = hauteur), `sets.json` dit bien `house_front pos[1] = 48,56`
= `street_y`. Mais au point (x,z) de cette ancre, **il n'y a pas de sol à ce niveau** : le premier
rayon vertical trouve −8,95. Autrement dit l'ancre calculée par `ops/assets.py` (géométriquement :
« dalle verte la plus proche / bâtiment le plus proche ») tombe dans un trou du décor.

Aucune formule de caméra ne répare ça : **c'est la position de l'ancre qui est fausse**, et elle a été
choisie sans jamais regarder l'image. C'est exactement le cas d'usage du **scouteur** (lot 2 du plan) :
rendre 24 positions × 3 distances, faire choisir par le juge visuel, geler le résultat.

## Le point « au lit »

Le lit, la pose et la caméra sont maintenant cohérents entre eux (`headOnPillow = true`, ratio 1,19),
mais le juge refuse et l'image montre les pieds près du bord. Le cadre 9:16 est le facteur limitant :
un corps de 2,77 allongé ne rentre pas confortablement. Deux options, à trancher :
1. cadrer plus large (1,9 h) en acceptant de voir toute la chambre ;
2. tourner ce plan en 16:9 (widescreen) — c'est le seul plan où la largeur manque vraiment.
