---
sticker: emoji//26f5
title: Pourquoi un voilier remonte au vent
description: Air sur la voile, eau sur la dérive, forces et équilibre. Une simulation à manipuler pour comprendre comment un bateau avance vers le vent qui le pousse.
lang: fr
publish: true
---
Poussé par le vent, un voilier peut pourtant avancer vers lui, à 45° environ. Il y arrive parce qu'il a deux ailes : la **voile** dans l'air et la **dérive** dans l'eau. Aucune des deux ne suffit seule.

```simulation
voilier
vent: 12
cap: 45
```

Le bateau reste au centre de l'image : on voit l'air et l'eau défiler comme si on était à bord. Le vent réel vient du haut. Les bouées rouges, elles, sont ancrées : si elles défilent, c'est que le bateau avance.

Chaque résultat peut s'ouvrir : cliquez sur une valeur, ou sur une force dans l'image, pour la repérer sur le bateau, voir sa formule puis le calcul avec les valeurs du moment. Sous l'image, « Départ arrêté » lâche le bateau immobile, avec les réglages choisis. Le curseur fonctionne comme celui d'une vidéo : on peut revenir en arrière, s'arrêter sur un instant ou aller voir la suite. Si vous changez un réglage, la suite est recalculée à partir de l'instant affiché. Le bouton « ? » explique comment bien régler le bateau à l'allure choisie.

## La voile est une aile

L'air qui contourne la voile accélère du côté bombé et ralentit de l'autre. Cette différence de vitesse crée une différence de pression, donc une force. Dans la vue « Air sur la voile », l'orange marque l'air rapide et le bleu l'air lent.

On découpe cette force en deux :

- la **portance** $L$, perpendiculaire au vent ;
- la **traînée** $D$, dans le sens du vent.

$$
L = \tfrac{1}{2}\,\rho\,S\,v^2\,C_L(\alpha) \qquad D = \tfrac{1}{2}\,\rho\,S\,v^2\,C_D(\alpha)
$$

Ici $\rho$ est la densité de l'air, $S$ la surface de la voile, $v$ la vitesse du vent ressenti et $\alpha$ l'angle entre ce vent et la voile. Tout le réglage consiste à trouver le bon $\alpha$ :

- **trop faible**, la voile faseye : elle bat comme un drapeau et ne tire plus ;
- **autour de 20°**, elle tire au maximum ;
- **trop fort**, l'air ne suit plus la toile et part en tourbillons : la voile décroche.

> [!example] À essayer
> Lancez « Vent de travers », puis « Travers, trop bordé », dans la vue « Air sur la voile ». Les tourbillons apparaissent et la vitesse tombe de 6 à 3,5 nœuds.

## La dérive retient le bateau

Au près, la force du vent est surtout dirigée sur le côté : dans la situation de départ, environ 1 200 N de côté pour moins de 300 N vers l'avant. Sans rien pour le retenir, le bateau partirait en crabe.

La dérive s'y oppose. Le bateau glisse un peu de travers, d'environ 5°, et l'eau aborde donc la dérive avec un petit angle. Cela suffit à créer une portance : l'eau est plus de 800 fois plus dense que l'air, et 1 m² de dérive équilibre 20 m² de voile.

> [!example] À essayer
> Lancez « Au près, sans dérive ». Le bateau avance encore, mais il glisse de près de 40° : il ne remonte presque plus au vent.

## L'équilibre

À vitesse constante, la force du vent et la force de l'eau sont exactement opposées. C'est ce que montrent les deux grandes flèches : même longueur, sens contraires.

$$
\vec{F}_{\text{vent}} + \vec{F}_{\text{eau}} = \vec{0}
$$

Avec le découpage « Avancer / côté », on lit les deux équilibres séparément. Vers l'avant, la poussée compense la résistance de l'eau : c'est ce qui fixe la **vitesse**. Sur le côté, la dérive compense la voile : c'est ce qui fixe le **glissement**.

### Si les forces s'annulent, pourquoi le bateau avance-t-il ?

Parce qu'une force ne sert pas à entretenir une vitesse : elle sert à la **changer**. C'est la deuxième loi de Newton, ici vers l'avant :

$$
m\,\frac{dV}{dt} = F_{\text{avancer}} - F_{\text{freiner}}
$$

Si la différence est nulle, la vitesse ne change plus. Elle ne tombe pas à zéro. Une voiture à vitesse constante sur l'autoroute est dans le même cas : son moteur pousse exactement autant que l'air et la route la freinent.

Au départ, l'eau ne freine presque pas et le bateau accélère. Mais plus il va vite, plus elle freine. La vitesse se stabilise quand les deux forces se rejoignent.

De côté, c'est pareil. La dérive ne retient le bateau **que s'il glisse** : sans glissement, l'eau l'aborde droit devant et ne crée aucune portance. Le bateau dérive donc toujours un peu, à vitesse constante, juste assez pour que l'eau retienne autant que le vent pousse.

> [!example] À essayer
> Lancez « Au près », puis « Départ arrêté ». Les courbes « Fait avancer » et « Freine » se rejoignent en une vingtaine de secondes, et la vitesse se stabilise vers 5 nœuds. Passez ensuite sur « De côté » : le glissement diminue, mais ne disparaît pas. Revenez en arrière avec le curseur pour comparer deux instants.

Vers 9 secondes, la force de l'eau fait un bond. Jusque-là, le bateau glissait trop de travers et la dérive décrochait. Dès qu'il va assez vite, elle accroche l'eau et transforme un instant le glissement en poussée vers l'avant.

### Pourquoi le bateau penche

Les forces de la voile et de la dérive ne s'appliquent pas à la même hauteur : la voile tire en haut, la dérive retient en bas. Le bateau **gîte** jusqu'à ce que la stabilité de sa coque compense ce couple.

## Le vent que ressent le bateau

En avançant, le bateau crée son propre vent, comme à vélo. La voile travaille avec la combinaison des deux, le **vent apparent** :

$$
\vec{v}_{\text{apparent}} = \vec{v}_{\text{réel}} - \vec{v}_{\text{bateau}}
$$

Au près, ce vent est plus fort que le vent réel et vient davantage de l'avant. Il faut donc border la voile, c'est-à-dire la refermer. Au vent arrière, c'est l'inverse : le bateau fuit devant le vent et en ressent moins.

> [!example] À essayer
> Passez de « Au près » à « Vent arrière » en regardant le triangle des vents, en haut à gauche.

## Jusqu'où peut-on remonter ?

Plus on se rapproche du vent, plus la force tourne vers le côté et moins elle pousse. En dessous d'un certain angle, elle ne compense plus la résistance et le bateau s'arrête. Pour atteindre un point situé face au vent, il faut donc **louvoyer**, en zigzag.

La valeur « Gain contre le vent » mesure la progression utile. Serrer davantage le vent raccourcit la route mais ralentit le bateau : le meilleur compromis est ici autour de 40°.

## Ce que la simulation simplifie

- **Les forces** viennent d'un modèle classique : aile de profil mince tant que l'écoulement suit la voile, plaque inclinée après le décrochage. Le bateau est un dériveur fictif de 6 m et d'une tonne, avec une seule voile. Les ordres de grandeur sont réalistes, mais ce n'est pas un bateau existant.
- **L'écoulement** est calculé en direct autour de la voile et de la dérive, en deux dimensions et sans viscosité, par la méthode des tourbillons discrets. Il montre bien les phénomènes, mais les flèches ne sont pas déduites des particules.
- **L'eau autour de la coque** suit une approximation de coque fine. Les vagues ne sont pas dessinées, seulement comptées dans la résistance.
- **Le temps** est ralenti pour les particules et accéléré pour les réactions du bateau.
