# Écrire un mail avec postier

[English](../en/guide.md) · **Français**

Ce guide montre comment **utiliser** postier. Pour savoir comment il marche à l'intérieur, lis [Comment postier traduit une page en mail](traduction.md).

1. [En deux mots](#1-en-deux-mots)
2. [Ton premier mail](#2-ton-premier-mail)
3. [La ligne de commande](#3-la-ligne-de-commande)
4. [Depuis ton code](#4-depuis-ton-code)
5. [Bien écrire sa page](#5-bien-écrire-sa-page)
6. [Recettes](#6-recettes)
7. [Mobile et mode sombre](#7-mobile-et-mode-sombre)
8. [Avec un moteur de templates](#8-avec-un-moteur-de-templates)
9. [Ce que chaque messagerie affiche](#9-ce-que-chaque-messagerie-affiche)
10. [Envoyer le mail](#10-envoyer-le-mail)
11. [Quand ça ne marche pas](#11-quand-ça-ne-marche-pas)

## 1. En deux mots

Tu écris une page web normale, avec `flex`, `grid`, des variables et un fichier CSS à part. Postier en fait un mail qui marche partout, même dans l'ancien Outlook.

```mermaid
flowchart LR
  A["page.html<br>style.css"] --> B(["postier"])
  B --> C["mail.html"]
  B -.-> D["erreurs et<br>avertissements"]
  C --> E["ton service<br>d'envoi"]
```

Postier n'envoie rien : il rend du HTML, que tu donnes à ton service d'envoi.

## 2. Ton premier mail

Installe postier dans ton projet (avec npm : `npm install --save-dev @lucasvbr/postier`) :

```bash
bun add --dev @lucasvbr/postier
```

Crée une page `bienvenue.html` :

```html
<!doctype html>
<html lang="fr">
<head>
  <title>Bienvenue</title>
  <style>
    body { background: #f4f4f5; padding: 24px; font-family: Arial, sans-serif; color: #18181b }
    .carte { background: #ffffff; padding: 32px; border-radius: 12px }
    h1 { margin: 0 0 8px; font-size: 24px }
    p { margin: 0 0 24px; line-height: 1.5 }
    .bouton { display: inline-block; padding: 12px 20px; background: #7c3aed; color: #ffffff; text-decoration: none; border-radius: 8px }
  </style>
</head>
<body>
  <div class="carte">
    <h1>Bienvenue !</h1>
    <p>Ton compte est prêt. Il ne reste plus qu'à choisir un mot de passe.</p>
    <a class="bouton" href="https://example.com/mot-de-passe">Choisir mon mot de passe</a>
  </div>
</body>
</html>
```

Puis traduis-la :

```bash
bunx @lucasvbr/postier bienvenue.html -o mail.html
```

Ouvre `mail.html` dans ton navigateur : il doit ressembler à ta page. C'est ce fichier que tu envoies.

## 3. La ligne de commande

```bash
bunx @lucasvbr/postier <page.html> [options]
```

| Option | Rôle |
|---|---|
| `-o`, `--output <fichier>` | Écrit le mail dans un fichier. Sans elle, il s'affiche dans le terminal |
| `-w`, `--width <pixels>` | La largeur du mail : 600 par défaut, 200 au minimum |
| `--strict` | Échoue aussi sur un avertissement |
| `-h`, `--help` | Affiche l'aide |

Le CSS des `<style>`, des `<link rel="stylesheet">` et des `@import` est lu tout seul. Les fichiers sont cherchés à côté de la page, puis dans les paquets npm.

Les erreurs et les avertissements vont sur la sortie d'erreur, donc ils ne se mélangent jamais au mail. En cas d'échec, le code de sortie est 1 et rien n'est écrit. Avec `--strict`, une CI peut ainsi vérifier tous tes mails.

## 4. Depuis ton code

### `translateFile()` : depuis un fichier

```ts
import {translateFile} from '@lucasvbr/postier/file';

const mail = await translateFile('bienvenue.html');
```

Elle lit la page et ses feuilles de style. Il lui faut un disque, donc Bun ou Node.

### `translate()` : depuis du texte

```ts
import {translate} from '@lucasvbr/postier';

const mail = translate(html, {css: '.carte { padding: 32px }'});
```

Elle ne lit aucun fichier : du texte entre, du texte sort. Une page avec un `<link>` ou un `@import` est refusée ; passe le CSS avec l'option `css`.

### Les options

| Option | Par défaut | Rôle |
|---|---|---|
| `css` | | Une feuille de style, lue avant celles de la page |
| `width` | `600` | La largeur du mail, en pixels |
| `onWarning` | | Appelée pour chaque détail perdu |

### Gérer les problèmes

Un **avertissement** n'empêche rien, il signale un détail perdu. Une **erreur** lance une `PostierError`, qui contient tous les problèmes d'un coup :

```ts
import {describe, PostierError, translate} from '@lucasvbr/postier';

try {
  const mail = translate(html, {onWarning: (problem) => console.warn(describe(problem))});
} catch (error) {
  if (!(error instanceof PostierError)) throw error;
  for (const {source, line, message} of error.problems) console.error(source, line, message);
}
```

`describe()` écrit un problème sur une ligne, sous la forme `fichier:ligne: message`.

## 5. Bien écrire sa page

**Le `<body>` est la fenêtre du mail.** Sa couleur de fond remplit tout l'écran, et son contenu est centré sur 600 pixels. Pas besoin d'un conteneur avec `max-width: 600px`.

**Mets une largeur à chaque image.** Sans elle, l'ancien Outlook affiche le fichier à sa taille réelle. Son adresse doit être complète, et son `alt` rempli : beaucoup de messageries bloquent les images au départ.

**Choisis des polices courantes.** `@font-face` est copié dans le mail, mais peu de messageries le suivent. Termine toujours par une police connue, comme `Arial, sans-serif`.

**Utilise des liens, pas des `<button>`.** Un bouton ne fait rien dans un mail.

**Ajoute un texte d'aperçu.** C'est la phrase que la boîte de réception affiche après l'objet. Mets-la en premier dans la page, cachée :

```html
<div hidden>Ton compte est prêt, il reste une étape.</div>
<p>Bonjour !</p>
```

**Oublie `position` et `float`.** Un `flex` ou une `grid` fait presque toujours l'affaire.

### Avec un framework CSS

Tu peux en utiliser un au lieu d'écrire ton CSS. Installe-le avec npm, relie-le à ta page, et traduis la page avec `translateFile()` ou la ligne de commande :

```bash
bun add bootstrap
```

```xml
<link rel="stylesheet" href="bootstrap/dist/css/bootstrap.css">
```

Ceux-ci sont testés, chacun avec une page comparée à son mail. Tu peux les voir dans [les démos](https://projects.lucasvbr.dev/postier/fr/demos/) :

| Framework | Feuille de style |
|---|---|
| Bootstrap 5 | `bootstrap/dist/css/bootstrap.css` |
| Bulma 1 | `bulma/css/bulma.css` |
| Foundation 6 | `foundation-sites/dist/css/foundation.css` |
| Milligram | `milligram/dist/milligram.css` |
| Open Props | `open-props/open-props.min.css` |
| Pastel | `@lucasvbr/pastel-css` |
| Pico 2 | `@picocss/pico/css/pico.css` |
| Simple.css | `simpledotcss/simple.css` |
| Tailwind 4, daisyUI 5 | Le fichier que Tailwind construit à partir de ta page |
| Water.css | `water.css/out/water.css` |

Avec Tailwind, construis d'abord le CSS :

```bash
bunx @tailwindcss/cli -i input.css -o mail.css
bunx @lucasvbr/postier mail.html -o resultat.html
```

Ce qu'un framework fait avec du JavaScript (menus, fenêtres), avec `:hover` ou avec `position` n'a pas sa place dans un mail. Les avertissements à ce sujet sont normaux.

## 6. Recettes

Chaque recette est une page complète en réduction : copie-la et change les couleurs.

### Un en-tête : logo à gauche, lien à droite

```html
<style>
  header { display: flex; align-items: center; justify-content: space-between; padding: 16px 0 }
</style>
<header>
  <img src="https://example.com/logo.png" alt="Example" width="120">
  <a href="https://example.com">Mon compte</a>
</header>
```

### Une icône et son texte

L'icône garde sa taille, et le texte prend le reste.

```html
<style>
  .info { display: flex; gap: 12px; align-items: center }
  .info p { flex: 1; margin: 0 }
</style>
<div class="info">
  <img src="https://example.com/colis.png" alt="" width="40">
  <p>Ton colis est parti ce matin.</p>
</div>
```

### Trois cartes, qui s'empilent sur mobile

`auto-fit` fait passer les cartes les unes sous les autres dès qu'elles ne tiennent plus. Aucune media query à écrire.

```html
<style>
  .cartes { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 16px }
  .cartes div { padding: 16px; background: #f4f4f5; border-radius: 8px }
</style>
<div class="cartes">
  <div>Rapide</div>
  <div>Simple</div>
  <div>Gratuit</div>
</div>
```

### Le récapitulatif d'une commande

Des données en lignes et en colonnes sont un vrai tableau : utilise `<table>`. `border-collapse` enlève l'espace que les navigateurs laissent entre les cellules.

```html
<style>
  table { width: 100%; border-collapse: collapse }
  th, td { padding: 8px 0; text-align: left; border-bottom: 1px solid #e4e4e7 }
  .prix { text-align: right }
</style>
<table>
  <tr><th>Article</th><th class="prix">Prix</th></tr>
  <tr><td>Carnet</td><td class="prix">12 €</td></tr>
  <tr><td>Stylo</td><td class="prix">4 €</td></tr>
</table>
```

### Un bouton centré

```html
<style>
  .action { text-align: center }
  .action a { display: inline-block; padding: 12px 24px; background: #7c3aed; color: #ffffff; text-decoration: none; border-radius: 8px }
</style>
<div class="action"><a href="https://example.com">Voir ma commande</a></div>
```

Pour un bouton sur toute la largeur, remplace `inline-block` par `block`.

### Un pied de page discret

```html
<style>
  footer { padding-top: 24px; text-align: center; font-size: 13px; color: #71717a }
  footer a { color: inherit }
</style>
<footer>
  Tu reçois ce mail car tu as un compte. <a href="https://example.com/stop">Me désinscrire</a>
</footer>
```

## 7. Mobile et mode sombre

**Sur mobile**, écris une media query comme d'habitude. Une ligne qui passe en `column` s'empile :

```html
<style>
  .deux { display: flex; gap: 24px }
  .deux div { flex: 1 }
  @media (max-width: 480px) {
    .deux { flex-direction: column; gap: 12px }
  }
</style>
<div class="deux"><div>Adresse</div><div>Paiement</div></div>
```

**En mode sombre**, il y a deux façons de faire. La plus courte est `light-dark()`, à condition d'annoncer les deux modes avec `color-scheme` :

```html
<style>
  :root { color-scheme: light dark }
  body { background: light-dark(#ffffff, #18181b); color: light-dark(#18181b, #f4f4f5) }
</style>
<p>Ce texte reste lisible la nuit.</p>
```

L'autre est `@media (prefers-color-scheme: dark)`. Le résultat est le même.

Toutes les messageries ne suivent pas ces règles (voir [le tableau](#9-ce-que-chaque-messagerie-affiche)). Ton mail doit donc rester lisible sans elles.

## 8. Avec un moteur de templates

Le plus sûr est de **remplir d'abord, puis traduire** :

```mermaid
flowchart LR
  A["template<br>EJS, Pug, Handlebars…"] --> B["page HTML<br>remplie"]
  D["données"] --> B
  B --> C(["postier"]) --> E["mail"]
```

Postier voit alors le vrai texte, et calcule les bonnes largeurs.

Tu peux aussi faire l'inverse, **traduire une fois et remplir à chaque envoi**. Les marqueurs comme `{{nom}}` sont gardés dans un texte ou une adresse :

```html
<p>Bonjour {{nom}}, <a href="{{lien}}">confirme ton adresse</a>.</p>
```

Mais attention à trois pièges :

- **Dans une valeur CSS**, `{{couleur}}` est refusé : postier doit connaître la valeur pour calculer.
- **Autour des lignes d'un `<table>`**, une boucle comme `{{#each}}` est déplacée avant le tableau. C'est la règle du HTML, tous les navigateurs font pareil.
- **Une largeur qui dépend du texte** est calculée pour `{{nom}}`, pas pour « Alexandra ». Donne plutôt une largeur fixe, ou `flex: 1`.

## 9. Ce que chaque messagerie affiche

La **mise en page** est la même partout. Seuls les détails changent :

| | Ancien Outlook (Windows) | Gmail | Apple Mail | Outlook.com | Yahoo |
|---|---|---|---|---|---|
| Colonnes, espaces, boutons | Oui | Oui | Oui | Oui | Oui |
| Media queries de largeur | Non | Oui (1) | Oui | Oui | Oui |
| Mode sombre du mail | Non | Non | Oui | Oui | Non |
| Coins arrondis | Non | Oui | Oui | Oui | Oui |
| Ombres (`box-shadow`) | Non | Non (2) | Oui | Oui | Non |
| Dégradés | Non (3) | Oui | Oui | Non (3) | Non (3) |
| Images de fond | Non (3) | Oui | Oui | Oui | Oui |

1. Sauf dans l'application mobile avec un compte qui n'est pas de Google, et sur le site mobile.
2. Sauf dans l'application mobile avec un compte qui n'est pas de Google.
3. Une couleur unie les remplace. Pour une image de fond, ajoute un `background-color`.

Ces informations viennent de [Can I email](https://www.caniemail.com), relevées en janvier 2027. La première ligne est ce que postier cherche à garantir : le résultat est contrôlé dans Chromium, et seulement simulé pour l'ancien Outlook.

« L'ancien Outlook » est l'application Windows classique. Microsoft la maintient [au moins jusqu'en 2035](https://mc.merill.net/message/MC1594989) : les tableaux ont encore de beaux jours devant eux.

## 10. Envoyer le mail

Le résultat est un document HTML complet. Donne-le tel quel au champ `html` de ton service d'envoi, sans le passer dans un outil qui réécrit le HTML : les commentaires `<!--[if mso]>` ont l'air inutiles, mais l'ancien Outlook en a besoin.

Postier ne fait que le HTML. Pense aussi à :

- **une version texte**, pour les lecteurs qui n'affichent pas le HTML ;
- **un lien de désinscription**, pour une newsletter ;
- **un envoi de test** dans les vraies messageries de tes lecteurs, avant un envoi important.

## 11. Quand ça ne marche pas

Commence par lire les messages : ils donnent le fichier, la ligne, et souvent quoi écrire à la place.

```html
<style>
  .badge { position: absolute; top: 0 }
  .badge:hover { color: red }
</style>
<div class="badge">Nouveau</div>
<img src="photo.jpg" alt="Une table">
```

Affiche :

```
error    mail.html:2: "position: absolute" is impossible in a mail: use flex or grid
error    mail.html:2: "top: 0" is impossible in a mail: use margin or padding
error    mail.html:6: <img src="photo.jpg"> needs a width: without it, Outlook shows its real size
```

| Ce que tu vois | La raison | Quoi faire |
|---|---|---|
| `needs a width` | L'image n'a pas de largeur | Ajouter `width="300"` |
| `will not load in a mail` | L'adresse de l'image est relative | Mettre une adresse en `https://` |
| `uses a variable that does not exist` | La variable n'est définie nulle part | La définir, ou écrire `var(--x, valeur)` |
| `cannot be converted to pixels` | Une unité comme `vw` | Utiliser `px`, `rem` ou `%` |
| `is on the web: download it` | Une feuille de style en ligne, comme Google Fonts | La copier à côté de la page |
| `can't be read from here` | Un `<link>` ou un `@import` avec `translate()` | Utiliser `translateFile()`, ou l'option `css` |
| `hidden on large screens and shown on small ones` | Un élément réservé au mobile | L'afficher partout, ou l'enlever |
| `is over 102 KB` | Le mail est trop long pour Gmail | Raccourcir le contenu |
| Un texte passe à la ligne trop tôt | Sa largeur est estimée, et la police est large | Lui donner une largeur, ou `flex: 1` |
| Les colonnes ne s'empilent pas | Rien ne le demande dans le CSS | Ajouter une media query, `flex-wrap` ou `auto-fit` |
| Le mode sombre ne change rien | La messagerie ne le suit pas, comme Gmail | Choisir des couleurs lisibles dans les deux cas |
