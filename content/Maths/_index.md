---
sticker: emoji//1f4d0
title: Maths
lang: fr
publish: true
---
## 🗺️ Carte des maths

```mermaid
---
config:
  flowchart:
    wrappingWidth: 360
    nodeSpacing: 22
    rankSpacing: 45
---
flowchart LR
  M(["Maths"])
  M --- ALG["Algèbre"]
  M --- ANA["Analyse"]
  M --- APP["Maths appliquées"]
  M --- PRO["Probabilités<br/>et statistiques"]
  M --- GEO["Géométrie<br/>et topologie"]

  ALG --- ALG1["Algèbre linéaire<br/>Algèbre abstraite<br/>Algèbre multilinéaire"]
  ANA --- ANA1["Analyse réelle<br/>Analyse complexe<br/>Analyse fonctionnelle<br/>Analyse harmonique"]
  APP --- APP1["Optimisation<br/>Analyse numérique<br/>Traitement du signal<br/>Machine learning"]
  PRO --- PRO1["Probabilités<br/>Inférence bayésienne<br/>Séries temporelles<br/>Modèles probabilistes"]
  GEO --- GEO1["Géométrie euclidienne<br/>Géométrie différentielle<br/>Topologie"]

  classDef racine fill:#5b86ad55,stroke:#5b86ad,stroke-width:2px
  classDef alg fill:#5b86ad26,stroke:#5b86ad
  classDef ana fill:#5c9a7c26,stroke:#5c9a7c
  classDef app fill:#c08a3e26,stroke:#c08a3e
  classDef pro fill:#8a6bb026,stroke:#8a6bb0
  classDef geo fill:#b8696a26,stroke:#b8696a
  class M racine
  class ALG,ALG1 alg
  class ANA,ANA1 ana
  class APP,APP1 app
  class PRO,PRO1 pro
  class GEO,GEO1 geo
```

## À quoi ça sert

> [!example]- 🔢 Algèbre
>
> | Domaine | Notion | Exemple |
> | --- | --- | --- |
> | [[Maths - Algebre Lineaire\|Algèbre linéaire]] | Vecteurs | Représentation d'une image en vecteur |
> | | Matrices | Produit X·w en régression |
> | | Tenseurs | Batch d'images en deep learning |
> | | Valeurs propres | PCA pour réduction de dimension |
> | | Décompositions | Compression d'image par SVD |
> | Algèbre abstraite | Groupes | Symétries d'un polygone |
> | | Anneaux | Arithmétique modulaire RSA |
> | | Corps | Calculs en cryptographie |
> | Algèbre multilinéaire | | Tenseurs en réseaux de neurones |

> [!example]- 📈 Analyse
>
> | Domaine | Notion | Exemple |
> | --- | --- | --- |
> | Analyse réelle | Calcul différentiel | Optimisation par gradient |
> | | Séries | Séries de Taylor pour approximation |
> | | Équations différentielles | Modèle logistique |
> | Analyse complexe | | Intégrales par résidus |
> | Analyse fonctionnelle | Espaces de Hilbert | Moindres carrés |
> | Analyse harmonique | Transformées de Fourier | Spectrogramme audio |
> | | Convolution | Filtrage passe-bas gaussien |

> [!example]- 🛠️ Maths appliquées
>
> | Domaine | Notion | Exemple |
> | --- | --- | --- |
> | Optimisation | Convexe | LASSO pour sélection de variables |
> | | Non convexe | Entraînement de réseaux neuronaux |
> | Analyse numérique | Méthodes itératives | Gradient conjugué pour Ax=b |
> | Traitement du signal | Séries temporelles | Prévision ARIMA |
> | | Convolution | Filtre gaussien passe-bas |
> | | Transformées | Fourier pour détection de fréquence |
> | Machine learning | Supervisé | Régression linéaire |
> | | Non supervisé | Clustering k-means |
> | | Deep learning : CNN | Détection d'objets |
> | | Deep learning : RNN | Prédiction de séries |
> | | Deep learning : Transformers | Traduction automatique |

> [!example]- 🎲 Probabilités et statistiques
>
> | Domaine | Exemple |
> | --- | --- |
> | Probabilités | Loi normale pour modéliser le bruit |
> | Inférence bayésienne | Mise à jour de croyances |
> | Séries temporelles | ARIMA pour prévision |
> | Modèles probabilistes | HMM pour suivi d'état |

> [!example]- 🌀 Géométrie et topologie
>
> | Domaine | Exemple |
> | --- | --- |
> | Géométrie euclidienne | Distance euclidienne pour k-NN |
> | Géométrie différentielle | Optimisation sur variétés |
> | Topologie | TDA pour analyse de formes |
