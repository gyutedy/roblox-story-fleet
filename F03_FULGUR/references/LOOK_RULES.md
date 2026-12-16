# LOOK_RULES — lumière et matériaux

Source : `RULES.md` du kit `roblox-town-shorts` + vidéo 1 du transcript.

- **Pas d'ACES** : `NoToneMapping` + `shadingLook()` après `OutputPass`. L'ACES lave la peau et les cheveux.
- Bloom : seuil **≥ 1,15**. Un seuil plus bas fait brûler les visages blancs et virer les expressions au brun.
- Matériaux mats : peau roughness ≈ 0,78, cheveux ≈ 0,68, pas de metalness/clearcoat sur les cheveux (sinon effet Lego).
- Soleil **blanc**, ciel **bleu** qui déborde en lumière ambiante, ombres **grises pâles et douces**. La version nuit : lune, étoiles, fenêtres lumineuses, lampadaires.
- Clé principale à **45° sur le côté et un peu au-dessus** du visage, plus une **rim light** qui détache la tête du fond. Les lumières suivent le personnage dans tous les plans.
- Éviter le double éclairage d'une pièce (lampe locale + lumière de scène) : c'est ce qui brûle les plafonds.
- Ce qu'on voit par une fenêtre : une image de **notre propre rue**, pas un tableau plat.
- Hauteur de caméra minimum ~0,35 au-dessus du sol pour les plans bas (le sol est un plan simple face).
