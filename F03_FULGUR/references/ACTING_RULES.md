# ACTING_RULES — animation

## Corps

Jambes presque aussi hautes que le torse, bras collés au corps, coudes et genoux articulés, cheveux en volumes, vêtements en tissu plat mais pas d'aplat monochrome.

## Marche

La jambe se balance **droite depuis la hanche** ; le genou ne plie que pendant le pas ; les hanches ne descendent jamais. Vitesse de foulée calculée depuis la distance parcourue (`path()` + `gait()`) pour que les pieds ne glissent pas.

## Règles

- `idle()` vivant : respiration, transfert de poids, dérive de tête. Aucune statue > 1 s.
- Virages amortis ; whip-turn avec léger dépassement pour les moments flippants.
- Anticipation avant les grands mouvements ; réaction ~0,25 s après le son.
- Ne jamais basculer un objet on/off en plein plan : le faire glisser.
- Accessoires tenus en main = objets monde placés à la main chaque frame, jamais parentés à un bras.
- Écarter les personnages d'au moins 0,3 ; vérifier mains contre murs et autres corps.
- Mains qui tiennent un objet près du visage : lever les bras sur les côtés, coudes pliés vers le haut.
