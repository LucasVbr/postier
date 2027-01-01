# Comment postier traduit une page en mail

[English](../en/translation.md) · **Français**

Ce document explique **tout ce que fait postier** entre ta page et le mail : pourquoi, dans quel ordre, et avec quelles règles. Chaque exemple est produit par postier lui-même, et un test vérifie qu'ils sont à jour.

Tu veux seulement écrire un mail ? Commence par [le guide](guide.md).

1. [Le problème](#1-le-problème)
2. [Vue d'ensemble](#2-vue-densemble)
3. [Un exemple, étape par étape](#3-un-exemple-étape-par-étape)
4. [Étape 1 : lire le CSS](#4-étape-1--lire-le-css)
5. [Étape 2 : le modèle web](#5-étape-2--le-modèle-web)
6. [Étape 3 : les règles](#6-étape-3--les-règles)
7. [Mobile et mode sombre](#7-mobile-et-mode-sombre)
8. [Étape 4 : écrire le mail](#8-étape-4--écrire-le-mail)
9. [Erreurs et avertissements](#9-erreurs-et-avertissements)
10. [Toutes les propriétés](#10-toutes-les-propriétés)
11. [Les limites](#11-les-limites)
12. [Pourquoi ces choix](#12-pourquoi-ces-choix)
13. [Ajouter une règle](#13-ajouter-une-règle)
14. [Comment c'est vérifié](#14-comment-cest-vérifié)

## 1. Le problème

Un mail est du HTML, mais chaque messagerie l'affiche à sa façon :

- **L'ancien Outlook sur Windows** utilise le moteur de **Word**. Il ne connaît ni `flex`, ni `grid`, ni les coins arrondis. Il ne lit `max-width` que sur un tableau, et le `padding` que sur une cellule.
- **Gmail** comprend `display: flex`, mais pas `justify-content` ni `flex-direction`. Une ligne simple marche, le reste se casse.
- **Apple Mail** comprend presque tout.

Le détail par messagerie est dans [le guide](guide.md#9-ce-que-chaque-messagerie-affiche).

Le plus petit point commun, ce sont **les tableaux, avec le style écrit sur chaque élément**. C'est donc ce que postier produit.

La grande différence avec le web : un navigateur **calcule** la mise en page au moment d'afficher. Ici, on ne peut pas compter sur la messagerie pour le faire. Postier fait donc ce travail à l'avance, pour une largeur connue : **600 pixels**. C'est ce qui rend la traduction possible.

## 2. Vue d'ensemble

C'est une **transformation de modèles**, en quatre étapes :

```mermaid
flowchart TD
  A["HTML + CSS"] -->|"1. lire le CSS, calculer le style de chaque élément"| S["Éléments + styles"]
  S -->|"2. ranger la page en boîtes et en textes"| W["Modèle web<br>src/web.ts"]
  W -->|"3. appliquer les règles"| M["Modèle mail<br>src/mail.ts"]
  M -->|"4. écrire le HTML"| H["HTML de mail"]
```

Le **modèle web** décrit ce que l'auteur voulait : « une ligne, avec 24 px entre les éléments ». Le **modèle mail** ne contient que des formes que toutes les messageries savent dessiner : « trois cellules de 288, 24 et 288 px ». Toute l'intelligence est dans les règles qui passent de l'un à l'autre.

Si tu as fait de la métamodélisation, voici les mots qui correspondent :

| Terme | Dans postier |
|---|---|
| Métamodèle source | Les types `WebBox` et `WebText`, dans `src/web.ts` |
| Métamodèle cible | Le type `Block`, dans `src/mail.ts` |
| Transformation modèle vers modèle (M2M) | Les règles, dans `src/rules/` |
| Transformation modèle vers texte (M2T) | Le générateur, dans `src/generate.ts` |

Dans les exemples qui suivent, `…` remplace ce qui se répète partout : les attributs des tableaux (`role="presentation" cellpadding="0" cellspacing="0" border="0"`) et la police par défaut.

## 3. Un exemple, étape par étape

Prenons une ligne avec un mot à gauche et un prix à droite, et suivons-la jusqu'au bout.

```html
<style>
  .prix { display: flex; justify-content: space-between; padding: 16px; background: #f4f4f5 }
  .prix b { color: #7c3aed }
</style>
<div class="prix"><span>Total</span><b>24 €</b></div>
```

**Étape 1, le CSS.** Chaque élément reçoit son style final. Le `<b>` est gras à cause du navigateur, violet à cause de la feuille de style, et sa taille de 16 px vient de son parent.

**Étape 2, le modèle web.** La syntaxe HTML et CSS a disparu, il reste des boîtes :

```js
{kind: 'box', tag: 'div', style: {display: 'flex', 'justify-content': 'space-between', 'padding-top': '16px', /* … */}, children: [
  {kind: 'box', tag: 'span', style: {/* … */}, children: [{kind: 'text', text: 'Total'}]},
  {kind: 'box', tag: 'b', style: {color: '#7c3aed', 'font-weight': 'bold', /* … */}, children: [{kind: 'text', text: '24 €'}]},
]}
```

**Étape 3, les règles.** C'est ici que tout se calcule :

1. la boîte a un fond et du `padding`, donc elle devient un **cadre**. Il lui reste 600 − 2 × 16 = **568 px** à l'intérieur ;
2. c'est un `flex` en ligne, donc une rangée de **cellules** ;
3. rien ne fixe la largeur des enfants, donc on estime leur texte : « Total » fait **36 px**, et « 24 € » en gras **41 px** ;
4. il reste 568 − 36 − 41 = **491 px**. `space-between` les met entre les deux.

Le modèle mail n'a plus rien à deviner :

```js
{kind: 'frame', paint: {'background-color': '#f4f4f5'}, padding: [16, 16, 16, 16], children: [
  {kind: 'columns', cells: [
    {kind: 'cell', width: 36, nowrap: true, children: [{kind: 'text', html: 'Total'}]},
    {kind: 'gap', width: 491},
    {kind: 'cell', width: 41, nowrap: true, children: [{kind: 'text', html: '24 €'}]},
  ]},
]}
```

**Étape 4, le HTML.** Chaque forme s'écrit toujours de la même façon. En reprenant la page de départ :

```html
<style>
  .prix { display: flex; justify-content: space-between; padding: 16px; background: #f4f4f5 }
  .prix b { color: #7c3aed }
</style>
<div class="prix"><span>Total</span><b>24 €</b></div>
```

Devient :

```html
<style>
  @media (max-width: 599px) {
    .p1{width:auto!important}
  }
</style>
<table … width="100%">
  <tr>
    <td bgcolor="#f4f4f5" style="background-color:#f4f4f5;padding:16px">
      <table … width="100%">
        <tr>
          <td width="36" valign="top" style="width:36px;white-space:nowrap">
            <div style="margin:0;…">Total</div>
          </td>
          <td width="491" class="p1" style="width:491px;font-size:0;line-height:0">&nbsp;</td>
          <td width="41" align="right" valign="top" style="width:41px;white-space:nowrap">
            <div style="margin:0;font-family:Times, serif;font-size:16px;font-weight:bold;color:#7c3aed">24 €</div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
```

La classe `p1` sert sur mobile : c'est l'espace vide qui rétrécit, pas les mots.

## 4. Étape 1 : lire le CSS

Le but : savoir, pour chaque élément, la valeur finale de chaque propriété. C'est ce que fait un navigateur.

### D'où vient le CSS

Quatre sources, qui passent toutes par le même chemin :

1. les styles par défaut des navigateurs (un `<h1>` est gros et gras), dans `src/defaults.ts` ;
2. l'option `css` de `translate()` ;
3. les `<style>` de la page, et les `<link rel="stylesheet">` avec `translateFile()`, dans l'ordre où ils apparaissent ;
4. les attributs `style="…"`.

Les vieux attributs de présentation (`width`, `align`, `valign`, `bgcolor`) comptent aussi, comme s'ils étaient du CSS très faible.

Les `@import` sont suivis, à côté du fichier ou dans un paquet npm (`@import '@lucasvbr/pastel-tokens'`). Il faut passer par `translateFile()` ou la ligne de commande : `translate()` ne lit aucun fichier.

Après cette étape, plus personne ne sait d'où venait une valeur, sauf les messages d'erreur, qui gardent le fichier et la ligne.

### La cascade : qui gagne ?

Quand plusieurs déclarations visent le même élément, on les compare dans cet ordre, et on s'arrête à la première différence :

```mermaid
flowchart TD
  A["Deux déclarations<br>pour la même propriété"] --> B{"Même origine ?"}
  B -->|non| B1["navigateur &lt; feuille de style &lt; attribut style<br>!important passe devant"]
  B -->|oui| C{"Même couche ?"}
  C -->|non| C1["la dernière couche gagne<br>hors couche bat toutes les couches"]
  C -->|oui| D{"Même spécificité ?"}
  D -->|non| D1["#id &gt; .classe &gt; balise"]
  D -->|oui| E["la dernière écrite gagne"]
```

Avec `!important`, l'ordre des couches (`@layer`) est inversé : la première déclarée gagne.

La **spécificité** est gardée en un seul nombre : un million par `#id`, mille par classe, un par balise. Comparer deux sélecteurs revient à comparer deux nombres.

| Sélecteur | Nombre |
|---|---|
| `p` | 1 |
| `.carte p` | 1 001 |
| `.carte .titre` | 2 000 |
| `#total` | 1 000 000 |
| `:where(.carte) p` | 1, car `:where()` ne compte pas |

Une couche passe avant la spécificité. Ici, un simple `p` bat donc un `#id` :

```html
<style>
  @layer base, theme;
  @layer theme { p { color: #0000ff } }
  @layer base { #total { color: #ff0000 } }
</style>
<p id="total" style="margin: 0">Bleu</p>
```

Devient :

```html
<p style="margin:0;font-family:Times, serif;font-size:16px;color:#0000ff">Bleu</p>
```

### Le reste du calcul

- **Variables** : chaque `var(--x)` est remplacé par sa valeur, ou par sa valeur de secours. Les enfants reçoivent le résultat, et `@property` est respecté. Avec une variable inconnue, la propriété reprend sa valeur de départ, comme dans un navigateur, et postier te prévient.
- **Raccourcis** : `padding: 8px 12px` devient quatre propriétés, `flex: 1` en devient trois. Les règles n'ont ainsi qu'une seule forme à lire.
- **Héritage** : `color` ou `font-size` passent aux enfants, pas `padding` ni `background`.
- **Unités** : `em`, `rem`, `%`, `pt`, `calc()`, `min()`, `max()` et `clamp()` deviennent des pixels.
- **`light-dark(clair, sombre)`** : on garde la bonne couleur selon `color-scheme`. Le mail reçoit ainsi un mode sombre sans écrire de media query.
- **CSS imbriqué** : `.card { h2 { … } }` est mis à plat.
- **`@supports`** : postier répond comme un navigateur moderne.
- **Vieux navigateurs** : `:-moz-…`, `display: -ms-flexbox` et les autres sont sautés sans rien dire, comme le font les navigateurs modernes.
- **`vw`** dans une taille de police est calculé pour chaque écran : 1024 px de large pour un ordinateur.

### Les couleurs

`hsl()`, `oklch()`, `color-mix()` et les autres deviennent `#rrggbb`, seule écriture comprise partout avec les noms comme `white`.

Il n'y a pas de transparence dans l'ancien Outlook. Postier **mélange donc la couleur avec le fond** qui est derrière. Du blanc à 50 % sur du noir devient un gris :

```html
<div style="background: #000000; padding: 8px; color: rgb(255 255 255 / 50%)">Gris</div>
```

Devient :

```html
<table … width="100%">
  <tr>
    <td bgcolor="#000000" style="background-color:#000000;padding:8px">
      <div style="margin:0;font-family:Times, serif;font-size:16px;color:#808080">Gris</div>
    </td>
  </tr>
</table>
```

## 5. Étape 2 : le modèle web

La page devient un arbre de **boîtes** et de **textes** (`src/web.ts`). Chaque boîte porte :

- sa balise et ses attributs ;
- son style final sur grand écran ;
- un style de plus pour chaque autre écran (voir [Mobile et mode sombre](#7-mobile-et-mode-sombre)) ;
- sa ligne dans le fichier, pour les messages.

On range aussi chaque boîte dans une famille, car les règles en dépendent :

| Famille | Exemples | Comportement |
|---|---|---|
| Bloc | `<div>`, `<p>`, `<h1>` | Prend toute la ligne |
| En ligne | `<b>`, `<a>`, `<span>` | Fait partie du texte |
| « Atomique » | `<img>`, `inline-block` | Dans la ligne, mais avec sa propre taille |

Un `<a>` ou un `<span>` qui contient un bloc devient un bloc lui aussi.

Les éléments cachés sont retirés. Les balises impossibles dans un mail (`<form>`, `<video>`, `<svg>`…) sont refusées ici, avec un conseil.

## 6. Étape 3 : les règles

Une règle reçoit une boîte et **la largeur disponible**, et rend des blocs du modèle mail. Elle donne à ses enfants la largeur qu'il leur reste, et ainsi de suite : la largeur descend dans l'arbre, de 600 px jusqu'au plus petit texte.

Voici comment `layoutBlock()` choisit la règle :

```mermaid
flowchart TD
  A["Une boîte"] --> I{"Une image ?"}
  I -->|oui| I1["Image"]
  I -->|non| B{"Un lien avec un fond<br>ou du padding ?"}
  B -->|oui| B1["Bouton"]
  B -->|non| T{"Un tableau de données<br>ou une liste à puces ?"}
  T -->|oui| T1["Gardé tel quel"]
  T -->|non| D{"display ?"}
  D -->|flex| F["Cellules, ou blocs superposés"]
  D -->|grid| G["Une rangée de cellules par ligne"]
  D -->|autre| N["Blocs et textes qui se suivent"]
  F & G & N --> C{"Un fond, une bordure,<br>du padding ou une largeur ?"}
  C -->|oui| C1["Entouré d'un cadre"]
  C -->|non| C2["La boîte disparaît,<br>son contenu reste"]
```

### `display: flex` : une ligne devient un tableau

Chaque enfant devient une cellule. `gap` devient une cellule vide, car les marges entre cellules n'existent pas dans un mail.

```html
<div style="display: flex; gap: 24px">
  <div style="flex: 1">Gauche</div>
  <div style="flex: 1">Droite</div>
</div>
```

Devient :

```html
<table … width="100%">
  <tr>
    <td width="288" valign="top" style="width:288px">
      <div style="margin:0;…">Gauche</div>
    </td>
    <td width="24" style="width:24px;font-size:0;line-height:0">&nbsp;</td>
    <td width="288" valign="top" style="width:288px">
      <div style="margin:0;…">Droite</div>
    </td>
  </tr>
</table>
```

Ici : 600 − 24 = 576, partagés en deux, donc 288 chacun.

### Le calcul des largeurs

C'est l'algorithme des navigateurs, dans `src/rules/sizes.ts` :

```mermaid
flowchart TD
  A["Taille de base de chacun :<br>flex-basis, sinon width, sinon son texte"] --> B{"Reste-t-il<br>de la place ?"}
  B -->|oui| G["La partager<br>selon flex-grow"]
  B -->|"non, il en manque"| S["Réduire chacun selon<br>flex-shrink × sa taille"]
  G & S --> L{"Quelqu'un dépasse son<br>min-width ou max-width ?"}
  L -->|oui| F["Le figer à sa limite,<br>et recommencer sans lui"] --> B
  L -->|non| R["Arrondir au pixel entier,<br>sans changer le total"]
```

**Quand il manque de la place**, les plus grands perdent le plus. Deux éléments de 400 et 300 px font 700 px : il y en a 100 de trop. Le premier en perd 100 × 400 / 700 = 57, le second 43.

```html
<div style="display: flex">
  <div style="width: 400px">A</div>
  <div style="width: 300px">B</div>
</div>
```

Devient :

```html
<table … width="100%">
  <tr>
    <td width="343" valign="top" style="width:343px">
      <div style="margin:0;…">A</div>
    </td>
    <td width="257" valign="top" style="width:257px">
      <div style="margin:0;…">B</div>
    </td>
  </tr>
</table>
```

**Quand une limite est atteinte**, il faut un second tour. Avec deux `flex: 1`, chacun devrait avoir 300 px. Mais A en veut au moins 400 : on le fige, et B prend ce qui reste.

```html
<div style="display: flex">
  <div style="flex: 1; min-width: 400px">A</div>
  <div style="flex: 1">B</div>
</div>
```

Devient :

```html
<table … width="100%">
  <tr>
    <td width="400" valign="top" style="width:400px">
      <div style="margin:0;…">A</div>
    </td>
    <td width="200" valign="top" style="width:200px">
      <div style="margin:0;…">B</div>
    </td>
  </tr>
</table>
```

**L'arrondi** garde le total exact. Trois colonnes de 33,3, 33,3 et 33,4 donnent 33, 33 et 34 : le pixel perdu va à celui qui avait le plus grand reste. Sans cela, la rangée serait trop courte.

### Quand la largeur dépend du texte

Un navigateur mesure le texte avec la vraie police. Postier, lui, l'**estime** lettre par lettre avec les largeurs d'Arial (`src/measure.ts`), en millièmes de la taille de police :

| Lettre | T | o | t | a | l | Total |
|---|---|---|---|---|---|---|
| Millièmes | 600 | 556 | 278 | 556 | 222 | 2 212 |

À 16 px, « Total » fait donc 2,212 × 16 = 35,4, arrondis à 36 px. Le gras ajoute 7 %, et `letter-spacing` s'ajoute à chaque lettre.

Une estimation peut être un peu courte. Ces cellules reçoivent donc `white-space: nowrap`, pour que leur texte ne passe pas à la ligne.

### `justify-content` : des cellules vides

L'espace libre est connu, il suffit de le placer au bon endroit :

| Valeur | Cellules vides |
|---|---|
| `flex-start` | tout à droite |
| `center` | une moitié de chaque côté |
| `flex-end` | tout à gauche |
| `space-between` | entre les éléments |
| `space-around`, `space-evenly` | entre et autour |

`margin-left: auto` prend cet espace en priorité, comme sur le web. C'est l'astuce pour pousser un élément à droite.

```html
<div style="display: flex; justify-content: center">
  <div style="width: 100px">Logo</div>
</div>
```

Devient :

```html
<style>
  @media (max-width: 599px) {
    .p1{width:auto!important}
  }
</style>
<table … width="100%">
  <tr>
    <td width="250" class="p1" style="width:250px;font-size:0;line-height:0">&nbsp;</td>
    <td width="100" valign="top" style="width:100px">
      <div style="margin:0;…">Logo</div>
    </td>
    <td width="250" class="p1" style="width:250px;font-size:0;line-height:0">&nbsp;</td>
  </tr>
</table>
```

### `align-items` : l'attribut `valign`

`flex-start` donne `top`, `center` donne `middle`, `flex-end` donne `bottom`.

Le cas le plus subtil est `stretch`, la valeur par défaut : toutes les colonnes ont la même hauteur. Une cellule de tableau est toujours aussi haute que sa ligne. Le **fond et la bordure sont donc mis sur la cellule**, au lieu d'être sur un tableau à l'intérieur.

```html
<div style="display: flex">
  <div style="flex: 1; padding: 8px; background: #eeeeee">Court</div>
  <div style="flex: 1; padding: 8px">Long<br>texte</div>
</div>
```

Devient :

```html
<table … width="100%">
  <tr>
    <td width="300" valign="top" bgcolor="#eeeeee" style="width:300px;background-color:#eeeeee">
      <table … width="100%">
        <tr>
          <td style="padding:8px">
            <div style="margin:0;…">Court</div>
          </td>
        </tr>
      </table>
    </td>
    <td width="300" valign="top" style="width:300px">
      <table … width="100%">
        <tr>
          <td style="padding:8px">
            <div style="margin:0;…">Long<br>texte</div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
```

Le fond gris descend jusqu'en bas, même si son texte est plus court. Le `padding`, lui, reste sur un tableau à l'intérieur : dans une même rangée, l'ancien Outlook donne à toutes les cellules le plus grand `padding` vertical.

### `flex-direction: column` : des blocs les uns sous les autres

`gap` devient un espace vertical. Un espace vertical est toujours un petit tableau vide : les marges ne sont pas fiables partout.

```html
<div style="display: flex; flex-direction: column; gap: 16px">
  <div>Haut</div>
  <div>Bas</div>
</div>
```

Devient :

```html
<div style="margin:0;…">Haut</div>
<table … width="100%"><tr><td height="16" style="height:16px;font-size:0;line-height:16px">&nbsp;</td></tr></table>
<div style="margin:0;…">Bas</div>
```

Avec `align-items: center`, chaque élément devient un tableau centré, aussi large que son contenu.

### `flex-wrap: wrap`

On remplit une ligne tant que les éléments tiennent, puis on en commence une autre. Chaque ligne est un tableau. Ici, deux éléments font 250 + 16 + 250 = 516 px, et le troisième ne tient plus :

```html
<div style="display: flex; flex-wrap: wrap; gap: 16px">
  <div style="width: 250px">A</div>
  <div style="width: 250px">B</div>
  <div style="width: 250px">C</div>
</div>
```

Devient :

```html
<style>
  @media (max-width: 599px) {
    .p3{width:auto!important}
  }
  @media (max-width: 515px) {
    .p1{display:block!important;width:100%!important;box-sizing:border-box!important}
    .p2{display:block!important;width:100%!important;height:16px!important}
    .p3{display:none!important}
  }
</style>
<table … width="100%">
  <tr>
    <td width="250" valign="top" class="p1" style="width:250px">
      <div style="margin:0;…">A</div>
    </td>
    <td width="16" class="p2" style="width:16px;font-size:0;line-height:0">&nbsp;</td>
    <td width="250" valign="top" class="p1" style="width:250px">
      <div style="margin:0;…">B</div>
    </td>
    <td width="84" class="p3" style="width:84px;font-size:0;line-height:0">&nbsp;</td>
  </tr>
</table>
<table … width="100%"><tr><td height="16" style="height:16px;font-size:0;line-height:16px">&nbsp;</td></tr></table>
<table … width="100%">
  <tr>
    <td width="250" valign="top" class="p1" style="width:250px">
      <div style="margin:0;…">C</div>
    </td>
    <td width="350" class="p3" style="width:350px;font-size:0;line-height:0">&nbsp;</td>
  </tr>
</table>
```

Sous 516 px, même deux éléments ne tiennent plus : ils passent tous les uns sous les autres.

Pour trouver cette largeur, postier recoupe les lignes pour des écrans de plus en plus étroits, jusqu'à ce que le résultat change. Des colonnes en `%` rétrécissent avec la rangée, donc elles ne s'empilent jamais seules : il faut une media query, comme `col-md-6` dans Bootstrap.

### Les marges négatives d'une rangée

La plupart des frameworks font leurs colonnes ainsi : chacune a 12 px de chaque côté, et la rangée a des marges de −12 px pour cacher l'espace aux deux bouts. Un mail ne peut pas sortir de son parent, donc postier **retire cet espace à la première et à la dernière colonne** :

```html
<style>
  .row { display: flex; margin: 0 -12px }
  .col { width: 50%; padding: 0 12px; box-sizing: border-box }
</style>
<div class="row"><div class="col">A</div><div class="col">B</div></div>
```

Devient :

```html
<table … width="100%">
  <tr>
    <td width="300" valign="top" style="width:300px">
      <table … width="100%">
        <tr>
          <td style="padding:0 12px 0 0">
            <div style="margin:0;…">A</div>
          </td>
        </tr>
      </table>
    </td>
    <td width="300" valign="top" style="width:300px">
      <table … width="100%">
        <tr>
          <td style="padding:0 0 0 12px">
            <div style="margin:0;…">B</div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
```

Un bloc avec des marges négatives en haut, en bas ou sur les côtés de son parent marche aussi, comme l'en-tête d'une carte qui touche les bords : le `padding` du parent passe à ses enfants. Partout ailleurs, une marge négative est une erreur.

### `display: grid`

1. **Lire les colonnes** : `1fr 2fr`, `repeat(3, 1fr)`, `minmax(200px, 1fr)`, `repeat(auto-fit, …)`.
2. **Calculer leur largeur** : d'abord les tailles fixes, puis `auto` (selon le contenu), puis les `fr` se partagent le reste.
3. **Placer les éléments** de gauche à droite, en respectant `grid-column: span 2` ou `grid-column: 1 / 3`.
4. **Chaque ligne de la grille devient un tableau**. Un élément sur deux colonnes reçoit la largeur des deux, plus le `gap` entre elles.

```html
<div style="display: grid; grid-template-columns: 1fr 2fr; gap: 12px">
  <div>A</div>
  <div>B</div>
  <div style="grid-column: span 2">C</div>
</div>
```

Devient :

```html
<table … width="100%">
  <tr>
    <td width="196" valign="top" style="width:196px">
      <div style="margin:0;…">A</div>
    </td>
    <td width="12" style="width:12px;font-size:0;line-height:0">&nbsp;</td>
    <td width="392" valign="top" style="width:392px">
      <div style="margin:0;…">B</div>
    </td>
  </tr>
</table>
<table … width="100%"><tr><td height="12" style="height:12px;font-size:0;line-height:12px">&nbsp;</td></tr></table>
<table … width="100%">
  <tr>
    <td width="600" valign="top" style="width:600px">
      <div style="margin:0;…">C</div>
    </td>
  </tr>
</table>
```

600 − 12 = 588, à partager en trois parts de 196 : une pour A, deux pour B. C prend tout : 196 + 12 + 392 = 600.

**Avec `auto-fit`**, c'est la largeur qui décide du nombre de colonnes. Pour des colonnes d'au moins 160 px avec 12 px entre elles, on en met autant que possible : 3 colonnes demandent 504 px, 4 en demanderaient 676. Et sous 504 px, tout s'empile :

```html
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px">
  <div>A</div>
  <div>B</div>
  <div>C</div>
</div>
```

Devient :

```html
<style>
  @media (max-width: 504px) {
    .p1{display:block!important;width:100%!important;box-sizing:border-box!important}
    .p2{display:block!important;width:100%!important;height:12px!important}
  }
</style>
<table … width="100%">
  <tr>
    <td width="192" valign="top" class="p1" style="width:192px">
      <div style="margin:0;…">A</div>
    </td>
    <td width="12" class="p2" style="width:12px;font-size:0;line-height:0">&nbsp;</td>
    <td width="192" valign="top" class="p1" style="width:192px">
      <div style="margin:0;…">B</div>
    </td>
    <td width="12" class="p2" style="width:12px;font-size:0;line-height:0">&nbsp;</td>
    <td width="192" valign="top" class="p1" style="width:192px">
      <div style="margin:0;…">C</div>
    </td>
  </tr>
</table>
```

### Les blocs normaux et leurs marges

Les blocs se suivent, et leurs marges deviennent des espaces. Sur le web, **deux marges qui se touchent fusionnent** : seule la plus grande compte. Postier fait pareil, y compris à travers un parent sans `padding` ni bordure. Dans un `flex` ou une `grid`, les marges ne fusionnent pas.

```html
<h2 style="margin: 0 0 8px">Titre</h2>
<p style="margin: 12px 0 0">Texte</p>
```

Devient :

```html
<h2 style="margin:0;font-family:Times, serif;font-size:24px;font-weight:bold;color:#000000">Titre</h2>
<table … width="100%"><tr><td height="12" style="height:12px;font-size:0;line-height:12px">&nbsp;</td></tr></table>
<p style="margin:0;…">Texte</p>
```

8 et 12 se touchent : il reste 12.

### `padding`, `background`, `border`, `width`

Dès qu'une boîte a un fond, une bordure, un `padding` ou une largeur à elle, elle devient un **cadre** : un tableau d'une seule cellule. Sans rien de tout ça, une `<div>` disparaît, et seul son contenu reste.

`box-sizing` est respecté : avec `content-box`, le `padding` s'ajoute à `width` ; avec `border-box`, il est compris dedans.

```html
<div style="max-width: 400px; margin: 0 auto; padding: 16px; background: #eef">Bonjour</div>
```

Devient :

```html
<!--[if mso]><table role="presentation" align="center" width="432" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table … width="100%" style="max-width:432px;margin:0 auto">
  <tr>
    <td bgcolor="#eeeeff" style="background-color:#eeeeff;padding:16px">
      <div style="margin:0;…">Bonjour</div>
    </td>
  </tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
```

La largeur est écrite **deux fois** : `max-width` pour les messageries modernes, et un tableau de largeur fixe que seul l'ancien Outlook peut voir. Ici, 400 + 2 × 16 = 432.

### Le texte

Chaque texte porte **tout son style** : police, taille, couleur, interligne. Les tableaux ne transmettent pas toujours ces valeurs, donc on ne compte pas sur l'héritage. À l'intérieur d'une phrase, un élément n'écrit que ce qui change par rapport au texte autour.

```html
<p style="margin: 0; line-height: 1.5">Un <b style="color: red">mot</b> et un <a href="https://example.com">lien</a></p>
```

Devient :

```html
<p style="margin:0;font-family:Times, serif;font-size:16px;line-height:24px;mso-line-height-rule:exactly;color:#000000">Un <b style="color:red">mot</b> et un <a href="https://example.com" style="color:#0000ee;text-decoration:underline">lien</a></p>
```

- `line-height: 1.5` devient `24px`, avec `mso-line-height-rule: exactly`, sinon Outlook n'y voit qu'un minimum.
- La couleur et le soulignement d'un lien sont toujours écrits, car chaque messagerie a les siens.
- Un `<span>` qui ne change rien disparaît.

### Les boutons

Un lien avec un fond ou du `padding` est un bouton. L'ancien Outlook ignore le `padding` d'un lien : le fond va donc sur une **cellule**, et `mso-padding-alt` donne l'espace à Outlook.

```html
<a href="https://example.com" style="display: inline-block; padding: 12px 24px; background: #7c3aed; color: white; border-radius: 8px">Voir</a>
```

Devient :

```html
<table …>
  <tr>
    <td align="left" bgcolor="#7c3aed" style="background-color:#7c3aed;border-radius:8px;mso-padding-alt:12px 24px"><a href="https://example.com" style="display:inline-block;font-family:Times, serif;font-size:16px;color:white;text-align:left;text-decoration:underline;padding:12px 24px">Voir</a></td>
  </tr>
</table>
```

Une hauteur (`min-height: 40px`) devient du `padding` au-dessus et au-dessous du texte, car un lien n'a pas de hauteur dans l'ancien Outlook.

### Un lien autour d'un bloc

`<a>` autour d'une carte entière ne marche pas partout, car certaines messageries n'acceptent pas un tableau dans un lien. Postier **répète donc le lien** sur chaque texte et chaque image de la carte. Le fond entre les textes n'est pas cliquable.

```html
<a href="https://example.com" style="display: block; color: #222222; text-decoration: none">
  <h3 style="margin: 0">Carnet</h3>
  <p style="margin: 0">12 €</p>
</a>
```

Devient :

```html
<h3 style="margin:0;font-family:Times, serif;font-size:18.72px;font-weight:bold;color:#222222"><a href="https://example.com" style="color:#222222;text-decoration:none">Carnet</a></h3>
<p style="margin:0;font-family:Times, serif;font-size:16px;color:#222222"><a href="https://example.com" style="color:#222222;text-decoration:none">12 €</a></p>
```

### Les images

L'attribut `width` est obligatoire : sans lui, l'ancien Outlook affiche l'image à sa taille réelle. Avec `width: 100%` et `max-width`, elle rétrécit sur mobile.

```html
<img src="https://example.com/photo.jpg" alt="Une table" width="300" style="display: block">
```

Devient :

```html
<img src="https://example.com/photo.jpg" alt="Une table" width="300" style="display:block;width:100%;max-width:300px;height:auto;border:0">
```

### Les listes et les tableaux de données

`<ul>`, `<ol>` et `<table>` marchent déjà dans les mails. Ils restent tels quels, avec leur style sur chaque élément. Une liste avec `list-style: none` est en général une mise en page : elle est traduite comme une `<div>`.

```html
<ul style="margin: 0; padding-left: 24px">
  <li>Un</li>
  <li>Deux</li>
</ul>
```

Devient :

```html
<ul style="margin:0;padding:0 0 0 24px;list-style-type:disc"> <li style="…;text-align:left">Un</li> <li style="…;text-align:left">Deux</li> </ul>
```

À l'intérieur d'une liste à puces ou d'un tableau, `flex` et `grid` sont refusés.

### Le texte d'aperçu

Si le premier élément de la page est caché (`hidden` ou `display: none`), son texte devient l'aperçu que les messageries affichent après l'objet du mail.

## 7. Mobile et mode sombre

Les media queries sont comprises, par exemple `@media (max-width: 480px)`, `(min-width: …)` ou `(prefers-color-scheme: dark)`.

Postier calcule le style de la page **une fois par écran**, puis il compare :

```mermaid
flowchart LR
  P["Page"] --> D["Style sur<br>grand écran"]
  P --> M["Style à<br>480 px"]
  P --> N["Style en<br>mode sombre"]
  D --> H["Écrit sur<br>chaque élément"]
  D & M --> C1["Différences"] --> S["Classes dans<br>un style en @media"]
  D & N --> C2["Différences"] --> S
```

Un élément qui change reçoit une classe, et seule la différence est écrite :

```html
<style>
  .ligne { display: flex; gap: 20px }
  .ligne div { flex: 1 }
  @media (max-width: 480px) {
    .ligne { flex-direction: column; gap: 8px }
  }
</style>
<div class="ligne"><div>Un</div><div>Deux</div></div>
```

Devient :

```html
<style>
  @media (max-width: 480px) {
    .p1{display:block!important;width:100%!important;box-sizing:border-box!important}
    .p2{display:block!important;width:100%!important;height:8px!important}
  }
</style>
<table … width="100%">
  <tr>
    <td width="290" valign="top" class="p1" style="width:290px">
      <div style="margin:0;…">Un</div>
    </td>
    <td width="20" class="p2" style="width:20px;font-size:0;line-height:0">&nbsp;</td>
    <td width="290" valign="top" class="p1" style="width:290px">
      <div style="margin:0;…">Deux</div>
    </td>
  </tr>
</table>
```

- `display: block` sur une cellule la fait passer sous la précédente : c'est ainsi que les colonnes s'empilent. La cellule vide du `gap` devient un espace vertical.
- `!important` est obligatoire : le style écrit sur l'élément gagnerait toujours sans lui.
- Deux éléments qui changent de la même façon partagent la même classe. Le `<style>` reste court, et Gmail n'en accepte que 16 Ko.

Une page écrite « mobile d'abord », avec `min-width`, donne le même résultat : postier part toujours du grand écran.

### Ce qui peut changer d'un écran à l'autre

- une ligne ou une grille qui s'empile ;
- le texte : taille, couleur, alignement, interligne ;
- le fond, la bordure et le `padding` ;
- `display: none`, pour cacher un élément.

Le reste est pareil sur tous les écrans, avec un avertissement : les marges entre les blocs, `justify-content`, et un nombre de colonnes qui passe de 4 à 2 (elles passent sur une seule colonne).

### Le mode sombre

Il marche de la même façon, avec `light-dark()` ou une media query :

```html
<style>
  :root { color-scheme: light dark }
  p { margin: 0; color: light-dark(#222222, #eeeeee) }
</style>
<p>Bonsoir</p>
```

Devient :

```html
<style>
  @media (prefers-color-scheme: dark) {
    .p1{color:#eeeeee!important}
  }
</style>
<p class="p1" style="margin:0;font-family:Times, serif;font-size:16px;color:#222222">Bonsoir</p>
```

Gmail et Yahoo ne lisent pas cette media query : le mail y garde ses couleurs claires, ou la messagerie les change à sa façon.

### Sans media query

**Rien ne s'empile**, comme sur le web : les colonnes rétrécissent. Pour empiler sans media query, utilise `flex-wrap: wrap` ou `repeat(auto-fit, …)`.

Quand une ligne mélange des parties fixes et flexibles (une icône et un texte), une classe `width: auto` sur les parties flexibles fait qu'elles rétrécissent en premier. C'est le `p1` qu'on voit dans plusieurs exemples.

## 8. Étape 4 : écrire le mail

Le générateur (`src/generate.ts`) ne décide rien : chaque forme du modèle mail a son HTML.

| Forme | HTML |
|---|---|
| `text` | `<p>`, `<h1>` ou `<div>`, avec tout son style |
| `image` | `<img>` avec sa largeur |
| `button` | Une cellule colorée autour d'un `<a>` |
| `spacer` | Un tableau vide d'une hauteur précise |
| `frame` | Un tableau d'une cellule |
| `columns` | Un tableau d'une rangée, avec une `<td>` par cellule |
| `raw` | Une liste ou un tableau de données, déjà écrit |

Autour de tout ça, il y a toujours la même enveloppe. Voici un mail entier, sans rien enlever :

```html
<body style="background: #f4f4f5"><p style="margin: 0">Bonjour</p></body>
```

Le mail complet :

```html
<!doctype html>
<html xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <title></title>
  <!--[if mso]>
  <xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml>
  <style>table {border-collapse: collapse; mso-table-lspace: 0; mso-table-rspace: 0}</style>
  <![endif]-->
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#f4f4f5" style="background-color:#f4f4f5">
    <tr>
      <td align="center">
        <!--[if mso]><table role="presentation" align="center" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;margin:0 auto">
          <tr>
            <td align="left">
              <p style="margin:0;font-family:Times, serif;font-size:16px;color:#000000">Bonjour</p>
            </td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>
```

C'est ici que se cachent les astuces pour l'ancien Outlook :

| Astuce | Pourquoi |
|---|---|
| `<!--[if mso]> … <![endif]-->` | Du HTML que seul l'ancien Outlook lit |
| `role="presentation"` | Les lecteurs d'écran n'annoncent pas un « tableau » |
| `cellpadding="0" cellspacing="0" border="0"` | Enlève les espaces par défaut |
| `bgcolor` en plus de `background-color` | Lu par les messageries les plus anciennes |
| `font-size: 0; line-height: 0` dans les cellules vides | Sinon, une cellule vide garde la hauteur d'une ligne de texte |
| `<o:PixelsPerInch>96` | Évite qu'Outlook agrandisse tout sur certains écrans |
| Un tableau extérieur à 100 % | Porte la couleur de fond de la fenêtre |

## 9. Erreurs et avertissements

Postier ne casse jamais un mail en silence.

- **Erreur** : la mise en page serait fausse. `translate()` lance une `PostierError` qui liste **tous** les problèmes, avec le fichier et la ligne.
- **Avertissement** : un détail est perdu, mais la mise en page reste juste. Il est envoyé à `onWarning`.

```html
<style>
  .menu { float: left }
  p { transition: color 1s }
</style>
<p>Bonjour</p>
<div class="menu">Menu</div>
<form></form>
```

Affiche :

```
error    mail.html:2: "float: left" is not supported: use flex
error    mail.html:7: <form> does not work in a mail: link to a page with the form
```

Quand il y a une erreur, les avertissements ne sont pas montrés : on règle d'abord ce qui bloque. Ici, celui de `transition` apparaîtra une fois les deux erreurs corrigées.

Le CSS qui ne s'applique à aucun élément n'est pas vérifié : tu peux réutiliser une feuille de style plus grande.

## 10. Toutes les propriétés

### Traduites

| Propriété | Devient |
|---|---|
| `display: flex`, `flex-direction`, `flex-wrap`, `order` | Un tableau par ligne, ou des blocs superposés |
| `flex`, `flex-grow`, `flex-shrink`, `flex-basis` | La largeur des cellules |
| `gap`, `row-gap`, `column-gap` | Des cellules ou des lignes vides |
| `justify-content` | Des cellules vides |
| `align-items`, `align-self` | `valign`, ou un tableau centré en colonne |
| `display: grid`, `grid-template-columns`, `grid-column` | Un tableau par ligne de la grille |
| `justify-items`, `justify-self` | Un tableau aligné dans la cellule |
| `width`, `min-width`, `max-width`, `box-sizing` | Des largeurs en pixels |
| `height`, `min-height` | La hauteur de la cellule |
| `margin`, `padding` | Des espaces vides, et le `padding` des cellules |
| `background`, `border` | Le style de la cellule, avec `bgcolor` |
| `color`, `font`, `line-height`, `letter-spacing`, `text-align`, `text-transform`, `text-decoration`, `white-space` | Le style de chaque texte |
| Variables, `calc()`, `min()`, `max()`, `clamp()` | Des valeurs calculées |

### Copiées telles quelles

Les messageries qui ne les connaissent pas les ignorent, sans casser la mise en page : `border-radius`, `box-shadow`, `text-shadow`, `opacity`, `overflow`, et les dégradés (leur première couleur sert de fond de secours).

### Refusées

| CSS | À la place |
|---|---|
| `position: absolute`, `fixed`, `sticky` | `flex` ou `grid` |
| `float` | `flex` |
| `transform` | Une image |
| `grid-template-areas`, `grid-row`, `grid-auto-flow: dense` | `grid-column` |
| Marges négatives, sauf pour annuler un `padding` | Revoir les espacements |
| `vw`, `vh` (`vw` passe dans une taille de police) | `%` ou `px` |
| `direction: rtl`, `dir="rtl"` | Pas encore possible |

### Ignorées, avec un avertissement

`transition`, `animation`, `:hover`, `::before`, `::after`, `filter`, `object-fit`, `z-index`, `max-height`…

Les règles qui dépendent du lecteur, comme `:focus` ou `@media (forced-colors: active)`, ne s'appliquent jamais.

### Ignorées sans rien dire

Celles qui n'ont presque pas d'effet visible dans un mail, comme `cursor`, `user-select`, `text-rendering`, et les propriétés préfixées comme `-webkit-…`. La liste est `SILENT`, dans `src/defaults.ts`.

## 11. Les limites

- **Coins arrondis et ombres** : absents de l'ancien Outlook.
- **Largeur des textes estimée** : avec une police très différente d'Arial, un élément dont la taille dépend de son texte peut être décalé de quelques pixels. L'ancien Outlook ignore aussi `white-space: nowrap` : si l'estimation est trop courte, le texte y passe à la ligne.
- **`%` et colonnes sans empilement sur mobile** : les valeurs sont calculées pour 600 px, puis rétrécies par la messagerie. C'est proche du web, mais pas identique.
- **Gmail avec un compte non Google** (application mobile) : il enlève les `<style>`, donc les colonnes ne s'empilent pas. Le mail reste lisible, en plus petit.
- **Mode sombre** : ignoré par Gmail et Yahoo.
- **Gmail coupe les mails de plus de 102 Ko** : postier te prévient.
- **Afficher sur mobile un élément caché sur grand écran** n'est pas possible.
- **Langues de droite à gauche** (arabe, hébreu) : pas encore possibles.

## 12. Pourquoi ces choix

**Deux modèles plutôt qu'un.** On pourrait modifier le HTML directement, mais chaque règle devrait alors comprendre ce que la précédente a laissé. Avec deux modèles, une règle lit du web et écrit du mail, sans jamais voir l'autre.

**Écrire la page en HTML et CSS, pas dans un nouveau langage.** Des outils comme MJML ont leurs propres balises à apprendre. Postier part de ce que tu connais déjà, et tu peux ouvrir ta page dans un navigateur à tout moment.

**Calculer, plutôt que demander à un navigateur.** Un vrai Chromium mesurerait le texte exactement. Mais il faudrait l'installer partout où l'on envoie des mails, pour gagner quelques pixels. Postier préfère estimer, et utiliser Chromium seulement dans ses tests.

**Une erreur plutôt qu'un mauvais mail.** Un mail envoyé ne se corrige pas. Mieux vaut bloquer avant.

**Une fonction pure.** `translate()` ne lit ni le disque ni le réseau : la même page donne toujours le même mail. Elle est simple à tester, et marche partout où il y a du JavaScript.

**Ne pas réécrire les parsers.** Lire le HTML et le CSS est un travail déjà très bien fait :

| Paquet | Rôle |
|---|---|
| `parse5` | Lit le HTML comme un navigateur, même mal fermé |
| `css-tree` | Lit le CSS |
| `css-select` | Dit si un élément correspond à un sélecteur |

Tout le reste (cascade, unités, couleurs, mise en page) est écrit dans postier.

## 13. Ajouter une règle

Le paquet est dans `packages/postier/` du dépôt : les chemins de cette page partent de là.

| Fichier | Rôle |
|---|---|
| `src/css.ts` | Lire les feuilles de style, les sélecteurs et les media queries |
| `src/style.ts` | La cascade, les raccourcis, et ce qui est refusé |
| `src/defaults.ts` | Les styles des navigateurs, et la liste des propriétés connues |
| `src/values.ts` | Les unités et les couleurs |
| `src/web.ts` | Le modèle web |
| `src/measure.ts` | La largeur estimée des textes |
| `src/rules/` | Les règles : `flow` (blocs), `flex`, `grid`, `columns` (cellules), `box`, `text`, `raw` (listes et tableaux), `sizes` (calculs) |
| `src/mail.ts` | Le modèle mail |
| `src/generate.ts` | Le HTML final |
| `src/translate.ts` | L'enchaînement des quatre étapes |
| `src/file.ts`, `src/cli.ts` | La lecture des fichiers, et la ligne de commande |

Pour ajouter une propriété :

1. l'ajouter à `SUPPORTED` dans `src/defaults.ts` (ou à `INHERITED` si les enfants la reçoivent), et à `INITIAL` dans `src/style.ts` si elle a une valeur par défaut ;
2. si c'est un raccourci, l'écrire dans `expand()` ;
3. la lire dans la règle concernée avec `style.get()` ou `style.px()` ;
4. ajouter un test, et un cas dans `test/pages/` pour le comparer au navigateur ;
5. lancer `bun run docs` si un exemple de la documentation change.

Prenons `text-transform`. Les enfants la reçoivent, donc elle va dans `INHERITED`. Sa valeur de départ est `none`, à mettre dans `INITIAL`. C'est un style de texte : il suffit alors d'une ligne dans `textCss()`, dans `src/rules/text.ts` :

```ts
'text-transform': style.get('text-transform'),
```

Tout le reste vient seul : la cascade, les variables, et même le changement sur mobile, car `vary()` compare ce que rend `textCss()` sur chaque écran.

## 14. Comment c'est vérifié

```mermaid
flowchart LR
  P["test/pages/*.html<br>test/frameworks/*.html"] --> C1["Chromium"]
  P --> T(["postier"]) --> C2["Chromium"]
  C1 --> W1["position de<br>chaque mot"]
  C2 --> W2["position de<br>chaque mot"]
  W1 & W2 --> Q{"Pareil ?"}
```

- **`bun run compare`** : le test le plus important, celui du schéma. Chaque page est affichée à côté de son mail, et **la position de chaque mot est comparée**. Sur grand écran, tous doivent être au même endroit, à 2 ou 3 pixels près. Sur mobile, aucun mot ne doit manquer ni dépasser, et ce qui passe en dessous sur la page doit passer en dessous dans le mail. Il y a aussi une page pour chacun de [ces frameworks CSS](guide.md#avec-un-framework-css), dans `test/frameworks/`.
- **`bun test`** : les calculs, les règles, la cascade et les erreurs. Il vérifie aussi cette documentation : ses exemples, ses liens, et que les deux langues ont la même structure.

L'ancien Outlook ne s'installe pas dans une CI. Le résultat a été contrôlé avec un simulateur (`@hyper-elements/email-clients`), **pas encore avec le vrai logiciel**. Avant d'envoyer un mail important, fais un envoi de test.
