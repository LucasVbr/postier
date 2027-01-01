# Writing an email with Postier

**English** · [Français](../fr/guide.md)

This guide shows how to **use** Postier. To learn how it works inside, read [How Postier translates a page into an email](translation.md).

1. [In short](#1-in-short)
2. [Your first email](#2-your-first-email)
3. [The command line](#3-the-command-line)
4. [From your code](#4-from-your-code)
5. [Writing a good page](#5-writing-a-good-page)
6. [Recipes](#6-recipes)
7. [Phones and dark mode](#7-phones-and-dark-mode)
8. [With a template engine](#8-with-a-template-engine)
9. [What each client shows](#9-what-each-client-shows)
10. [Sending the email](#10-sending-the-email)
11. [When something goes wrong](#11-when-something-goes-wrong)

## 1. In short

You write a normal web page, with `flex`, `grid`, variables and a separate CSS file. Postier turns it into an email that works everywhere, even in old Outlook.

```mermaid
flowchart LR
  A["page.html<br>style.css"] --> B(["Postier"])
  B --> C["mail.html"]
  B -.-> D["errors and<br>warnings"]
  C --> E["your sending<br>service"]
```

Postier sends nothing: it returns HTML, which you give to your sending service.

## 2. Your first email

Install Postier in your project (with npm: `npm install --save-dev @lucasvbr/postier`):

```bash
bun add --dev @lucasvbr/postier
```

Create a page named `welcome.html`:

```html
<!doctype html>
<html lang="en">
<head>
  <title>Welcome</title>
  <style>
    body { background: #f4f4f5; padding: 24px; font-family: Arial, sans-serif; color: #18181b }
    .card { background: #ffffff; padding: 32px; border-radius: 12px }
    h1 { margin: 0 0 8px; font-size: 24px }
    p { margin: 0 0 24px; line-height: 1.5 }
    .button { display: inline-block; padding: 12px 20px; background: #7c3aed; color: #ffffff; text-decoration: none; border-radius: 8px }
  </style>
</head>
<body>
  <div class="card">
    <h1>Welcome!</h1>
    <p>Your account is ready. All that is left is to choose a password.</p>
    <a class="button" href="https://example.com/password">Choose my password</a>
  </div>
</body>
</html>
```

Then translate it:

```bash
bunx @lucasvbr/postier welcome.html -o mail.html
```

Open `mail.html` in your browser: it should look like your page. This is the file you send.

## 3. The command line

```bash
bunx @lucasvbr/postier <page.html> [options]
```

| Option | Description |
|---|---|
| `-o`, `--output <file>` | Write the email in a file. Without it, the email is printed in the terminal |
| `-w`, `--width <pixels>` | Width of the email: 600 by default, 200 at least |
| `--strict` | Fail on warnings too |
| `-h`, `--help` | Show the help |

The CSS in `<style>`, `<link rel="stylesheet">` and `@import` is read automatically. Files are looked up next to the page, then in npm packages.

Errors and warnings go to the error output, so they never mix with the email. On failure, the exit code is 1 and nothing is written. With `--strict`, a CI can check all your emails this way.

## 4. From your code

### `translateFile()`: from a file

```ts
import {translateFile} from '@lucasvbr/postier/file';

const mail = await translateFile('welcome.html');
```

It reads the page and its stylesheets. It needs a disk, so Bun or Node.

### `translate()`: from text

```ts
import {translate} from '@lucasvbr/postier';

const mail = translate(html, {css: '.card { padding: 32px }'});
```

It reads no file: text in, text out. A page with a `<link>` or an `@import` is refused; pass the CSS with the `css` option instead.

### Options

| Option | Default | Description |
|---|---|---|
| `css` | | A stylesheet, read before those of the page |
| `width` | `600` | Width of the email, in pixels |
| `onWarning` | | Called for each detail that is lost |

### Handling problems

A **warning** stops nothing, it points out a lost detail. An **error** throws a `PostierError`, which holds all the problems at once:

```ts
import {describe, PostierError, translate} from '@lucasvbr/postier';

try {
  const mail = translate(html, {onWarning: (problem) => console.warn(describe(problem))});
} catch (error) {
  if (!(error instanceof PostierError)) throw error;
  for (const {source, line, message} of error.problems) console.error(source, line, message);
}
```

`describe()` writes a problem on one line, as `file:line: message`.

## 5. Writing a good page

**The `<body>` is the window of the email.** Its background fills the whole screen, and its content is centered on 600 pixels. You don't need a container with `max-width: 600px`.

**Give every image a width.** Without one, old Outlook shows the file at its real size. Its address must be complete, and its `alt` filled in: many clients block images at first.

**Choose common fonts.** `@font-face` is copied into the email, but few clients follow it. Always end with a well-known font, such as `Arial, sans-serif`.

**Use links, not `<button>`.** A button does nothing in an email.

**Add a preview text.** This is the sentence that inboxes show after the subject. Put it first in the page, hidden:

```html
<div hidden>Your account is ready, one step left.</div>
<p>Hello!</p>
```

**Forget `position` and `float`.** A `flex` or a `grid` almost always does the job.

### With a CSS framework

You can use one instead of writing your own CSS. Install it from npm, link it, and translate the page with `translateFile()` or the command line:

```bash
bun add bootstrap
```

```xml
<link rel="stylesheet" href="bootstrap/dist/css/bootstrap.css">
```

These ones are tested, each with a page that is compared with its email. You can see them in [the demos](https://projects.lucasvbr.dev/postier/demos/):

| Framework | Stylesheet |
|---|---|
| Bootstrap 5 | `bootstrap/dist/css/bootstrap.css` |
| Bulma 1 | `bulma/css/bulma.css` |
| Foundation 6 | `foundation-sites/dist/css/foundation.css` |
| Milligram | `milligram/dist/milligram.css` |
| Open Props | `open-props/open-props.min.css` |
| Pastel | `@lucasvbr/pastel-css` |
| Pico 2 | `@picocss/pico/css/pico.css` |
| Simple.css | `simpledotcss/simple.css` |
| Tailwind 4, daisyUI 5 | The file that Tailwind builds from your page |
| Water.css | `water.css/out/water.css` |

With Tailwind, build the CSS first:

```bash
bunx @tailwindcss/cli -i input.css -o mail.css
bunx @lucasvbr/postier mail.html -o result.html
```

What a framework does with JavaScript (menus, dialogs), with `:hover` or with `position` has no place in an email. Warnings about it are normal.

## 6. Recipes

Each recipe is a small but complete page: copy it and change the colors.

### A header: logo on the left, link on the right

```html
<style>
  header { display: flex; align-items: center; justify-content: space-between; padding: 16px 0 }
</style>
<header>
  <img src="https://example.com/logo.png" alt="Example" width="120">
  <a href="https://example.com">My account</a>
</header>
```

### An icon and its text

The icon keeps its size, and the text takes the rest.

```html
<style>
  .info { display: flex; gap: 12px; align-items: center }
  .info p { flex: 1; margin: 0 }
</style>
<div class="info">
  <img src="https://example.com/parcel.png" alt="" width="40">
  <p>Your parcel left this morning.</p>
</div>
```

### Three cards that stack on phones

`auto-fit` moves the cards below one another as soon as they no longer fit. There is no media query to write.

```html
<style>
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 16px }
  .cards div { padding: 16px; background: #f4f4f5; border-radius: 8px }
</style>
<div class="cards">
  <div>Fast</div>
  <div>Simple</div>
  <div>Free</div>
</div>
```

### An order summary

Data in rows and columns is a real table: use `<table>`. `border-collapse` removes the space that browsers leave between cells.

```html
<style>
  table { width: 100%; border-collapse: collapse }
  th, td { padding: 8px 0; text-align: left; border-bottom: 1px solid #e4e4e7 }
  .price { text-align: right }
</style>
<table>
  <tr><th>Item</th><th class="price">Price</th></tr>
  <tr><td>Notebook</td><td class="price">€12</td></tr>
  <tr><td>Pen</td><td class="price">€4</td></tr>
</table>
```

### A centered button

```html
<style>
  .action { text-align: center }
  .action a { display: inline-block; padding: 12px 24px; background: #7c3aed; color: #ffffff; text-decoration: none; border-radius: 8px }
</style>
<div class="action"><a href="https://example.com">See my order</a></div>
```

For a full-width button, replace `inline-block` with `block`.

### A quiet footer

```html
<style>
  footer { padding-top: 24px; text-align: center; font-size: 13px; color: #71717a }
  footer a { color: inherit }
</style>
<footer>
  You receive this email because you have an account. <a href="https://example.com/stop">Unsubscribe</a>
</footer>
```

## 7. Phones and dark mode

**For phones**, write a media query as usual. A row that becomes a `column` stacks:

```html
<style>
  .two { display: flex; gap: 24px }
  .two div { flex: 1 }
  @media (max-width: 480px) {
    .two { flex-direction: column; gap: 12px }
  }
</style>
<div class="two"><div>Address</div><div>Payment</div></div>
```

**For dark mode**, there are two ways. The shortest is `light-dark()`, as long as you announce both modes with `color-scheme`:

```html
<style>
  :root { color-scheme: light dark }
  body { background: light-dark(#ffffff, #18181b); color: light-dark(#18181b, #f4f4f5) }
</style>
<p>This text stays readable at night.</p>
```

The other is `@media (prefers-color-scheme: dark)`. The result is the same.

Not every client follows these rules (see [the table](#9-what-each-client-shows)), so your email must stay readable without them.

## 8. With a template engine

The safest way is to **fill in first, then translate**:

```mermaid
flowchart LR
  A["template<br>EJS, Pug, Handlebars…"] --> B["filled-in<br>HTML page"]
  D["data"] --> B
  B --> C(["Postier"]) --> E["email"]
```

Postier then sees the real text, and computes the right widths.

You can also do the opposite: **translate once, and fill in each time you send**. Placeholders such as `{{name}}` are kept in a text or an address:

```html
<p>Hello {{name}}, <a href="{{link}}">confirm your address</a>.</p>
```

But watch out for three traps:

- **In a CSS value**, `{{color}}` is refused: Postier must know the value to compute with it.
- **Around the rows of a `<table>`**, a loop such as `{{#each}}` is moved before the table. This is a rule of HTML, and every browser does the same.
- **A width that depends on the text** is computed for `{{name}}`, not for "Alexandra". Set a fixed width instead, or `flex: 1`.

## 9. What each client shows

The **layout** is the same everywhere. Only the details change:

| | Old Outlook (Windows) | Gmail | Apple Mail | Outlook.com | Yahoo |
|---|---|---|---|---|---|
| Columns, spaces, buttons | Yes | Yes | Yes | Yes | Yes |
| Width media queries | No | Yes (1) | Yes | Yes | Yes |
| Dark mode of the email | No | No | Yes | Yes | No |
| Rounded corners | No | Yes | Yes | Yes | Yes |
| Shadows (`box-shadow`) | No | No (2) | Yes | Yes | No |
| Gradients | No (3) | Yes | Yes | No (3) | No (3) |
| Background images | No (3) | Yes | Yes | Yes | Yes |

1. Except in the mobile app with an account that is not from Google, and on the mobile website.
2. Except in the mobile app with an account that is not from Google.
3. A plain color replaces them. For a background image, add a `background-color`.

This information comes from [Can I email](https://www.caniemail.com), as of January 2027. The first row is what Postier aims to guarantee: the result is checked in Chromium, and only simulated for old Outlook.

"Old Outlook" is the classic Windows application. Microsoft supports it [until at least 2035](https://mc.merill.net/message/MC1594989), so tables still have a long life ahead.

## 10. Sending the email

The result is a complete HTML document. Give it as it is to the `html` field of your sending service, without running it through a tool that rewrites HTML: the `<!--[if mso]>` comments look useless, but old Outlook needs them.

Postier only makes the HTML. Also think about:

- **a text version**, for readers that don't show HTML;
- **an unsubscribe link**, for a newsletter;
- **a test send** to the real clients of your readers, before an important email.

## 11. When something goes wrong

Start with the messages: they give the file, the line, and often what to write instead.

```html
<style>
  .badge { position: absolute; top: 0 }
  .badge:hover { color: red }
</style>
<div class="badge">New</div>
<img src="photo.jpg" alt="A table">
```

Prints:

```
error    mail.html:2: "position: absolute" is impossible in a mail: use flex or grid
error    mail.html:2: "top: 0" is impossible in a mail: use margin or padding
error    mail.html:6: <img src="photo.jpg"> needs a width: without it, Outlook shows its real size
```

| What you see | Why | What to do |
|---|---|---|
| `needs a width` | The image has no width | Add `width="300"` |
| `will not load in a mail` | The address of the image is relative | Use an address starting with `https://` |
| `uses a variable that does not exist` | The variable is defined nowhere | Define it, or write `var(--x, value)` |
| `cannot be converted to pixels` | A unit such as `vw` | Use `px`, `rem` or `%` |
| `is on the web: download it` | An online stylesheet, such as Google Fonts | Copy it next to the page |
| `can't be read from here` | A `<link>` or an `@import` with `translate()` | Use `translateFile()`, or the `css` option |
| `hidden on large screens and shown on small ones` | An element meant for phones only | Show it everywhere, or remove it |
| `is over 102 KB` | The email is too long for Gmail | Shorten the content |
| A text wraps too early | Its width is estimated, and the font is wide | Give it a width, or `flex: 1` |
| The columns don't stack | Nothing asks for it in the CSS | Add a media query, `flex-wrap` or `auto-fit` |
| Dark mode changes nothing | The client does not follow it, like Gmail | Choose colors that are readable either way |
