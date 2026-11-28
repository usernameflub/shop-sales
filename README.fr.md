# Ventes Shop : le chiffre de ventes de Shop sur n'importe quelle fiche produit Shopify

*[English version](README.md)*

Une petite extension Chrome. Ouvre une fiche produit sur n'importe quelle boutique Shopify : l'icône de l'extension affiche ce que l'**app Shop** dit des ventes des 30 derniers jours, par exemple **`100+`**. Plus besoin d'aller chercher le produit sur shop.com.

Elle a été faite chez [tern](https://in.tern.et), une petite marque de vêtements, pour suivre comment se passent les drops d'autres marques indépendantes. Tous les exemples ci-dessous viennent de la boutique de tern.

---

## Pourquoi

Shop (shop.com, l'app d'achat de Shopify) affiche une pastille sur les produits qui marchent : *« 100+ achetés le mois dernier »*. Ce chiffre est public, mais on ne le voit que sur Shop. Pour l'avoir quand on est sur le site d'une marque, il faut copier le nom du produit, chercher sur Shop, trouver la bonne boutique, ouvrir le produit.

L'extension fait ces étapes à ta place, en arrière-plan, et met le résultat sur l'icône.

## Ce que montre l'icône

| Pastille | Ce que ça veut dire |
|---|---|
| **`10+`**, **`50+`**, **`100+`**, **`1K+`** (noir) | Le palier de Shop sur 30 jours. `100+` veut dire *au moins* 100 vendus. |
| **`–`** (gris) | Le produit est sur Shop, mais Shop n'affiche pas de chiffre (trop peu de ventes, ou produit récent). |
| **`?`** (gris) | Shop a demandé une vérification. Clique sur l'icône : la fenêtre lit Shop par le chemin long. |
| *(rien)* | Ce n'est pas une fiche produit Shopify, ou le produit n'est pas sur Shop. |

Un clic sur l'icône ouvre une fenêtre avec le produit, le palier, la formule exacte de Shop, un bouton pour ouvrir le produit sur Shop, et **tes relevés précédents** de ce produit, un par jour : pendant un drop, tu vois le palier passer de `50+` à `100+`.

> **Le chiffre est un palier, pas un compte.** Shop arrondit à un palier inférieur (10, 50, 100, 1 000…). Un produit à `100+` en a vendu au moins 100, et peut-être bien plus. L'extension rapporte ce que dit Shop, elle n'estime jamais rien.

## Installer

L'extension n'est pas sur le Chrome Web Store. Elle se charge depuis ce dépôt :

1. Télécharge le code : **Code → Download ZIP**, puis décompresse (ou `git clone`).
2. Ouvre `chrome://extensions` dans Chrome.
3. Active le **Mode développeur** (en haut à droite).
4. Clique sur **Charger l'extension non empaquetée** et choisis le dossier qui contient `manifest.json`.
5. Épingle l'icône : la pièce de puzzle dans la barre d'outils, puis la punaise à côté de *Ventes Shop*.

Pour mettre à jour, remplace le contenu du dossier (ou `git pull`), puis clique sur la flèche de rechargement de l'extension dans `chrome://extensions`.

En option, un raccourci clavier pour ouvrir la fenêtre se règle dans `chrome://extensions/shortcuts`.

L'interface suit la langue de Chrome : en français si Chrome est en français, en anglais sinon.

## Comment ça marche, étape par étape

Tout le chemin, avec le **R4 Messenger Bag Lilac** de tern comme exemple.

```mermaid
sequenceDiagram
    participant Page as in.tern.et (fiche produit)
    participant CS as content.js
    participant BG as background.js
    participant Shop as shop.com

    Page->>CS: l'adresse contient /products/
    CS->>Page: GET /products/r4-messenger-bag-lilac.js
    Page-->>CS: { "id": 16060947464523, "variants": [...] }
    CS->>BG: produit 16060947464523
    BG->>Shop: GET /products/16060947464523
    Shop-->>BG: HTML de la page produit
    BG->>BG: lit approximateQuantitySoldLast30Days
    BG->>BG: affiche le palier sur l'icône
```

### 1. Repérer une fiche produit Shopify

Le script de page (`content.js`) ne tourne que sur les pages dont l'adresse contient `/products/`. Sur la boutique de tern :

```
https://in.tern.et/products/r4-messenger-bag-lilac
```

Toute boutique Shopify répond à la même adresse suivie de `.js`, avec le produit en JSON :

```
https://in.tern.et/products/r4-messenger-bag-lilac.js
→ { "id": 16060947464523, "handle": "r4-messenger-bag-lilac", "title": "R4 MESSENGER BAG LILAC", "variants": [...] }
```

Si la réponse est un JSON avec un `id` et des `variants`, c'est une fiche produit Shopify. Sur un autre site, la requête échoue ou renvoie du HTML, et le script s'arrête là. Ça marche aussi avec un préfixe de langue (`/fr-fr/products/…`) et depuis une collection (`/collections/…/products/…`).

### 2. Trouver le produit sur Shop

L'identifiant du produit dans la boutique est le même que celui de Shop. Pas besoin de chercher :

```
https://shop.com/products/16060947464523
→ redirige vers https://shop.com/products/16060947464523/r4-messenger-bag-lilac
```

### 3. Lire le chiffre

L'arrière-plan (`background.js`) charge cette page de Shop et y cherche deux choses :

- **`approximateQuantitySoldLast30Days`**, dans les données que Shop glisse dans la page. Ça ressemble à `"approximateQuantitySoldLast30Days",N`, où `N` est le palier (10, 50, 100…). Ce nombre devient la pastille (`N+`).
- **La pastille de Shop**, `data-testid="product-demand-pill"`, pour sa formule exacte (*« N+ achetés le mois dernier »*, dans la langue de Shop). Elle n'arrive pas toujours dans le premier morceau de HTML : la fenêtre ne l'affiche que quand elle est là.

### 4. Quand Shop refuse

Shop répond parfois aux requêtes automatiques par une page de vérification (HTTP 429). Dans ce cas :

- la vérification **automatique** s'arrête et met **`?`** sur l'icône. Elle n'ouvre jamais d'onglet d'elle-même ;
- **un clic sur l'icône** autorise la fenêtre à charger la page de Shop dans un onglet en arrière-plan, la lire une fois affichée, puis fermer l'onglet.

### 5. Cache et historique

- Chaque produit est lu **au plus une fois toutes les 6 heures**, peu importe combien de fois tu ouvres sa page. La charge sur Shop reste minime.
- Chaque lecture réussie est gardée, une ligne par produit et par jour, pendant 60 jours, dans le stockage local de l'extension. C'est de là que vient la liste *Relevés précédents*.

## Autorisations et vie privée

| Autorisation | Pourquoi |
|---|---|
| Script sur `https://*/*products/*` | Repérer les fiches produit sans clic. Il ne demande au **site visité** que son propre JSON produit. |
| `https://shop.com/*` | Lire la page Shop du produit. |
| `activeTab`, `scripting` | Lire le produit de la page ouverte quand tu cliques sur l'icône. |
| `storage` | Le cache de 6 heures et l'historique des relevés. |

- L'extension n'envoie de requêtes qu'à **la boutique visitée** et à **shop.com**. Pas de statistiques, pas de serveur à elle, aucun tiers.
- Les requêtes vers shop.com sont celles que ton navigateur ferait si tu ouvrais la page toi-même. Elles portent tes cookies habituels de shop.com, comme n'importe quelle page visitée.
- Rien ne quitte ton navigateur : l'historique reste dans le stockage local de Chrome. Supprimer l'extension l'efface.

À l'installation, Chrome prévient que l'extension peut « lire et modifier les données de tous les sites ». Ce message vient du script `/products/`, qui doit pouvoir tourner sur n'importe quelle boutique.

## Limites

- **Des paliers seulement.** Shop donne un palier, pas un nombre.
- **Seulement les produits présents sur Shop.** Une boutique qui ne vend pas sur Shop, ou un produit qui n'y est pas, n'affiche rien.
- **La page de Shop peut changer.** Le chiffre vient de la page de Shop, pas d'une API officielle. Si Shop renomme `approximateQuantitySoldLast30Days` ou le `data-testid` de la pastille, il faut modifier les deux expressions régulières de `parseShopHtml()` dans `background.js`.
- **Les boutiques headless** (Hydrogen et autres vitrines sur mesure) ne répondent pas toujours à `/products/<handle>.js`. Sur celles-là, rien ne s'affiche.
- **Chrome et navigateurs Chromium seulement** (Chrome, Arc, Brave, Edge). Manifest V3.

## Les fichiers

```
manifest.json        Manifeste de l'extension (Manifest V3)
background.js        Lecture de Shop, cache, historique, pastille de l'icône
content.js           Repère les fiches produit Shopify
popup.html/.css/.js  La fenêtre ouverte par un clic sur l'icône
_locales/en, fr      Textes de l'interface, en anglais et en français
icons/               Icônes de la barre d'outils
```

Pas de compilation, aucune dépendance. On modifie un fichier, puis on recharge l'extension dans `chrome://extensions`.

## Contribuer

Les issues et pull requests sont bienvenues, en particulier :

- quand Shop change sa page et que le chiffre ne s'affiche plus (joins l'adresse du produit) ;
- les traductions : copie `_locales/en/messages.json` dans un nouveau dossier nommé d'après le [code de langue](https://developer.chrome.com/docs/extensions/reference/api/i18n#locales).

## Avertissement

Projet indépendant, sans lien avec Shopify, ni approuvé ni soutenu par Shopify. « Shopify » et « Shop » sont des marques de Shopify Inc. L'extension lit des pages publiques à un rythme humain (au plus une requête Shop par produit toutes les 6 heures). À utiliser avec la même retenue.

## Licence

[MIT](LICENSE)
