# QA_RULES — contrôle qualité

## Boucle non négociable

1. Prévisualiser **chaque frame** en 360×640.
2. Construire des planches de 30 frames (6×5) numérotées.
3. Un agent ouvre **chaque** planche et rapporte par plage de frames et par catégorie.
4. Corriger tout ce qui est signalé, re-prévisualiser, re-contrôler jusqu'à approbation.
5. Ce n'est qu'alors qu'on rend en 1080×1920.

## Catégories

`CLIP` (objet traversant un visage ou un panneau), `POSE` (mains, pieds, corps), `FACE` (doit correspondre à la réplique parlée), `DETAIL` (décor, objets), `CAMERA` (dans un mur, angle répété), `LIGHT` (face plate, surexposition), `CONTINUITY` (accessoire qui change, saut).

## Défauts déjà documentés

Visage caché par un accessoire ; lampadaire qui pousse hors d'une tête ; géant qui masque le héros ; texte miroir ; manche décrochée ; bâton pris pour une flûte ; personnage qui traverse une vitre ; plafond brûlé par double lumière ; caméra dans un bâtiment (image unie).

## Verdict

`KEEP` seulement si toutes les planches ont été ouvertes, tous les défauts corrigés, et les mesures vérifiées. Sinon `REJECT` avec motifs. Ne jamais dire « parfait » à partir d'un échantillonnage.
