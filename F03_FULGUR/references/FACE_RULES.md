# FACE_RULES — visages

Décision utilisateur : les fichiers Roblox (visages classiques + tête-modèle) sont **acceptés et utilisés**. La couche d'animation reste écrite en code.

## Assets

- Tête : `roblox_head.json` (tête classique), jamais une sphère refaite à la main.
- Visages : stickers transparents issus des docs Creator Hub, material `MeshLambertMaterial` avec `alphaTest`, décalage de polygone (-0,5 / -2), exclus du GTAO (`gtaoSkipDecals`) sinon un rectangle papier apparaît.
- Taille du visage ≈ **0,9×** celle des docs, centrée ~**0,04** sous le centre de la tête ; sinon la bouche dépasse quand la tête s'incline.
- Cheveux : volumes mats et chunky (`benny`, `max`, `mom`) ; pas de coquilles fines qui font Lego.

## Expressions

17 expressions nommées : `smile`, `happy`, `angry`, `gritted`, `smug`, `nervous`, `scared`, `shocked`, `sad`, `cry`, `sleepy`, `evil`, `silly`, `deadpan`, `blank`, `disgust`, `hollowShock`. Attention : « Frightful » se lit comme de la colère, pas de la peur.

## Couche vivante (code)

- La bouche suit le volume de la voix **pendant les phrases de ce personnage seulement** ; le narrateur voix off ne fait pas de lip-sync.
- Clignement automatique, regards (`look [x,y]`), changement d'expression **sur le mot qui la motive**.
- Les expressions figées plus d'une seconde sont interdites.
- Une foule a un `mood` qui colle au beat.
- Un visage qui compte doit être lisible : de face ou 3/4 ; les mains, accessoires et poteaux ne doivent jamais le masquer.
