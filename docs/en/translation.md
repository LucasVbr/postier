# How postier translates a page into an email

**English** · [Français](../fr/traduction.md)

This document explains **everything postier does** between your page and the email: why, in what order, and with which rules. Every example is produced by postier itself, and a test checks that they are up to date.

Do you only want to write an email? Start with [the guide](guide.md).

1. [The problem](#1-the-problem)
2. [Overview](#2-overview)
3. [An example, step by step](#3-an-example-step-by-step)
4. [Step 1: reading the CSS](#4-step-1-reading-the-css)
5. [Step 2: the web model](#5-step-2-the-web-model)
6. [Step 3: the rules](#6-step-3-the-rules)
7. [Phones and dark mode](#7-phones-and-dark-mode)
8. [Step 4: writing the email](#8-step-4-writing-the-email)
9. [Errors and warnings](#9-errors-and-warnings)
10. [Every property](#10-every-property)
11. [Limits](#11-limits)
12. [Why these choices](#12-why-these-choices)
13. [Adding a rule](#13-adding-a-rule)
14. [How it is checked](#14-how-it-is-checked)

## 1. The problem

An email is HTML, but each client displays it in its own way:

- **Old Outlook on Windows** uses the engine of **Word**. It knows neither `flex`, nor `grid`, nor rounded corners. It only reads `max-width` on a table, and `padding` on a cell.
- **Gmail** understands `display: flex`, but not `justify-content` nor `flex-direction`. A simple row works, the rest breaks.
- **Apple Mail** understands almost everything.

The details for each client are in [the guide](guide.md#9-what-each-client-shows).

What they all share is **tables, with the style written on each element**. So this is what postier produces.

The big difference with the web: a browser **computes** the layout when it displays the page. Here, we can't rely on the client to do it. Postier does this work in advance, for a known width: **600 pixels**. This is what makes the translation possible.

## 2. Overview

It is a **model transformation**, in four steps:

```mermaid
flowchart TD
  A["HTML + CSS"] -->|"1. read the CSS, compute the style of each element"| S["Elements + styles"]
  S -->|"2. sort the page into boxes and texts"| W["Web model<br>src/web.ts"]
  W -->|"3. apply the rules"| M["Mail model<br>src/mail.ts"]
  M -->|"4. write the HTML"| H["Email HTML"]
```

The **web model** describes what the author wanted: "a row, with 24 px between the items". The **mail model** only contains shapes that every client can draw: "three cells of 288, 24 and 288 px". All the intelligence is in the rules that go from one to the other.

If you have studied metamodeling, here are the matching words:

| Term | In postier |
|---|---|
| Source metamodel | The `WebBox` and `WebText` types, in `src/web.ts` |
| Target metamodel | The `Block` type, in `src/mail.ts` |
| Model-to-model transformation (M2M) | The rules, in `src/rules/` |
| Model-to-text transformation (M2T) | The generator, in `src/generate.ts` |

In the examples below, `…` replaces what repeats everywhere: the attributes of tables (`role="presentation" cellpadding="0" cellspacing="0" border="0"`) and the default font.

## 3. An example, step by step

Let's take a row with a word on the left and a price on the right, and follow it to the end.

```html
<style>
  .price { display: flex; justify-content: space-between; padding: 16px; background: #f4f4f5 }
  .price b { color: #7c3aed }
</style>
<div class="price"><span>Total</span><b>24 €</b></div>
```

**Step 1, the CSS.** Each element gets its final style. The `<b>` is bold because of the browser, purple because of the stylesheet, and its size of 16 px comes from its parent.

**Step 2, the web model.** The HTML and CSS syntax is gone, only boxes remain:

```js
{kind: 'box', tag: 'div', style: {display: 'flex', 'justify-content': 'space-between', 'padding-top': '16px', /* … */}, children: [
  {kind: 'box', tag: 'span', style: {/* … */}, children: [{kind: 'text', text: 'Total'}]},
  {kind: 'box', tag: 'b', style: {color: '#7c3aed', 'font-weight': 'bold', /* … */}, children: [{kind: 'text', text: '24 €'}]},
]}
```

**Step 3, the rules.** This is where everything is computed:

1. the box has a background and some `padding`, so it becomes a **frame**. It has 600 − 2 × 16 = **568 px** left inside;
2. it is a `flex` in a row, so a row of **cells**;
3. nothing sets the width of the children, so their text is estimated: "Total" takes **36 px**, and "24 €" in bold **41 px**;
4. 568 − 36 − 41 = **491 px** are left. `space-between` puts them between the two.

The mail model has nothing left to guess:

```js
{kind: 'frame', paint: {'background-color': '#f4f4f5'}, padding: [16, 16, 16, 16], children: [
  {kind: 'columns', cells: [
    {kind: 'cell', width: 36, nowrap: true, children: [{kind: 'text', html: 'Total'}]},
    {kind: 'gap', width: 491},
    {kind: 'cell', width: 41, nowrap: true, children: [{kind: 'text', html: '24 €'}]},
  ]},
]}
```

**Step 4, the HTML.** Each shape is always written the same way. Starting again from the page:

```html
<style>
  .price { display: flex; justify-content: space-between; padding: 16px; background: #f4f4f5 }
  .price b { color: #7c3aed }
</style>
<div class="price"><span>Total</span><b>24 €</b></div>
```

Becomes:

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

The `p1` class is for phones: the empty space shrinks, not the words.

## 4. Step 1: reading the CSS

The goal: to know, for each element, the final value of each property. This is what a browser does.

### Where the CSS comes from

Four sources, which all go through the same path:

1. the default styles of browsers (an `<h1>` is big and bold), in `src/defaults.ts`;
2. the `css` option of `translate()`;
3. the `<style>` tags of the page, and the `<link rel="stylesheet">` with `translateFile()`, in the order they appear;
4. the `style="…"` attributes.

The old presentation attributes (`width`, `align`, `valign`, `bgcolor`) count too, as if they were very weak CSS.

`@import` rules are followed, next to the file or in an npm package (`@import '@lucasvbr/pastel-tokens'`). This needs `translateFile()` or the command line: `translate()` reads no file.

After this step, nothing knows where a value came from anymore, except the error messages, which keep the file and the line.

### The cascade: who wins?

When several declarations target the same element, they are compared in this order, and the first difference decides:

```mermaid
flowchart TD
  A["Two declarations<br>for the same property"] --> B{"Same origin?"}
  B -->|no| B1["browser &lt; stylesheet &lt; style attribute<br>!important goes first"]
  B -->|yes| C{"Same layer?"}
  C -->|no| C1["the last layer wins<br>outside of any layer beats them all"]
  C -->|yes| D{"Same specificity?"}
  D -->|no| D1["#id &gt; .class &gt; tag"]
  D -->|yes| E["the last one written wins"]
```

With `!important`, the order of the layers (`@layer`) is reversed: the first one declared wins.

**Specificity** is kept in a single number: a million for each `#id`, a thousand for each class, one for each tag. Comparing two selectors means comparing two numbers.

| Selector | Number |
|---|---|
| `p` | 1 |
| `.card p` | 1,001 |
| `.card .title` | 2,000 |
| `#total` | 1,000,000 |
| `:where(.card) p` | 1, because `:where()` does not count |

A layer comes before specificity. So here, a simple `p` beats an `#id`:

```html
<style>
  @layer base, theme;
  @layer theme { p { color: #0000ff } }
  @layer base { #total { color: #ff0000 } }
</style>
<p id="total" style="margin: 0">Blue</p>
```

Becomes:

```html
<p style="margin:0;font-family:Times, serif;font-size:16px;color:#0000ff">Blue</p>
```

### The rest of the work

- **Variables**: each `var(--x)` is replaced by its value, or by its fallback. Children receive the result, and `@property` is followed. With an unknown variable, the property goes back to its starting value, as in a browser, and postier warns you.
- **Shorthands**: `padding: 8px 12px` becomes four properties, `flex: 1` becomes three. The rules then have a single form to read.
- **Inheritance**: `color` or `font-size` go down to the children, `padding` and `background` don't.
- **Units**: `em`, `rem`, `%`, `pt`, `calc()`, `min()`, `max()` and `clamp()` become pixels.
- **`light-dark(light, dark)`**: the right color is kept, following `color-scheme`. The email gets a dark mode without any media query to write.
- **Nested CSS**: `.card { h2 { … } }` is flattened.
- **`@supports`**: postier answers like a modern browser.
- **Old browsers**: `:-moz-…`, `display: -ms-flexbox` and the like are skipped without a word, as modern browsers do.
- **`vw`** in a font size is computed for each screen: 1024 px wide for a computer.

### Colors

`hsl()`, `oklch()`, `color-mix()` and the others become `#rrggbb`, the only form understood everywhere, along with names such as `white`.

Old Outlook has no transparency. So postier **blends the color with the background** behind it. White at 50% on black becomes a gray:

```html
<div style="background: #000000; padding: 8px; color: rgb(255 255 255 / 50%)">Gray</div>
```

Becomes:

```html
<table … width="100%">
  <tr>
    <td bgcolor="#000000" style="background-color:#000000;padding:8px">
      <div style="margin:0;font-family:Times, serif;font-size:16px;color:#808080">Gray</div>
    </td>
  </tr>
</table>
```

## 5. Step 2: the web model

The page becomes a tree of **boxes** and **texts** (`src/web.ts`). Each box carries:

- its tag and its attributes;
- its final style on a large screen;
- one more style for each other screen (see [Phones and dark mode](#7-phones-and-dark-mode));
- its line in the file, for the messages.

Each box also belongs to a family, because the rules depend on it:

| Family | Examples | Behavior |
|---|---|---|
| Block | `<div>`, `<p>`, `<h1>` | Takes the whole line |
| Inline | `<b>`, `<a>`, `<span>` | Is part of the text |
| "Atomic" | `<img>`, `inline-block` | In the line, but with its own size |

An `<a>` or a `<span>` that contains a block becomes a block too.

Hidden elements are removed. Tags that are impossible in an email (`<form>`, `<video>`, `<svg>`…) are refused here, with some advice.

## 6. Step 3: the rules

A rule receives a box and **the available width**, and returns blocks of the mail model. It gives its children the width that is left, and so on: the width goes down the tree, from 600 px to the smallest text.

Here is how `layoutBlock()` picks the rule:

```mermaid
flowchart TD
  A["A box"] --> I{"An image?"}
  I -->|yes| I1["Image"]
  I -->|no| B{"A link with a background<br>or some padding?"}
  B -->|yes| B1["Button"]
  B -->|no| T{"A table of data<br>or a bulleted list?"}
  T -->|yes| T1["Kept as it is"]
  T -->|no| D{"display?"}
  D -->|flex| F["Cells, or blocks on top of each other"]
  D -->|grid| G["A row of cells for each line"]
  D -->|other| N["Blocks and texts one after another"]
  F & G & N --> C{"A background, a border,<br>some padding or a width?"}
  C -->|yes| C1["Put in a frame"]
  C -->|no| C2["The box disappears,<br>its content stays"]
```

### `display: flex`: a row becomes a table

Each child becomes a cell. `gap` becomes an empty cell, because margins between cells don't exist in an email.

```html
<div style="display: flex; gap: 24px">
  <div style="flex: 1">Left</div>
  <div style="flex: 1">Right</div>
</div>
```

Becomes:

```html
<table … width="100%">
  <tr>
    <td width="288" valign="top" style="width:288px">
      <div style="margin:0;…">Left</div>
    </td>
    <td width="24" style="width:24px;font-size:0;line-height:0">&nbsp;</td>
    <td width="288" valign="top" style="width:288px">
      <div style="margin:0;…">Right</div>
    </td>
  </tr>
</table>
```

Here: 600 − 24 = 576, shared between two, so 288 each.

### Computing the widths

This is the algorithm of browsers, in `src/rules/sizes.ts`:

```mermaid
flowchart TD
  A["Base size of each item:<br>flex-basis, or width, or its text"] --> B{"Is there<br>space left?"}
  B -->|yes| G["Share it<br>with flex-grow"]
  B -->|"no, some is missing"| S["Shrink each item by<br>flex-shrink × its size"]
  G & S --> L{"Does one break its<br>min-width or max-width?"}
  L -->|yes| F["Freeze it at its limit,<br>and start again without it"] --> B
  L -->|no| R["Round to whole pixels,<br>without changing the total"]
```

**When space is missing**, the biggest items lose the most. Two items of 400 and 300 px make 700 px: that is 100 too many. The first one loses 100 × 400 / 700 = 57, the second one 43.

```html
<div style="display: flex">
  <div style="width: 400px">A</div>
  <div style="width: 300px">B</div>
</div>
```

Becomes:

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

**When a limit is reached**, a second round is needed. With two `flex: 1`, each item should get 300 px. But A wants at least 400: it is frozen, and B takes what is left.

```html
<div style="display: flex">
  <div style="flex: 1; min-width: 400px">A</div>
  <div style="flex: 1">B</div>
</div>
```

Becomes:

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

**Rounding** keeps the exact total. Three columns of 33.3, 33.3 and 33.4 give 33, 33 and 34: the lost pixel goes to the one with the largest remainder. Without this, the row would be too short.

### When the width depends on the text

A browser measures the text with the real font. Postier **estimates** it letter by letter with the widths of Arial (`src/measure.ts`), in thousandths of the font size:

| Letter | T | o | t | a | l | Total |
|---|---|---|---|---|---|---|
| Thousandths | 600 | 556 | 278 | 556 | 222 | 2,212 |

At 16 px, "Total" takes 2.212 × 16 = 35.4, rounded up to 36 px. Bold adds 7%, and `letter-spacing` is added to each letter.

An estimate can be a little short. So these cells get `white-space: nowrap`, to keep their text on one line.

### `justify-content`: empty cells

The free space is known, so it only has to go to the right place:

| Value | Empty cells |
|---|---|
| `flex-start` | all on the right |
| `center` | one half on each side |
| `flex-end` | all on the left |
| `space-between` | between the items |
| `space-around`, `space-evenly` | between and around |

`margin-left: auto` takes this space first, as on the web. It is the usual trick to push an item to the right.

```html
<div style="display: flex; justify-content: center">
  <div style="width: 100px">Logo</div>
</div>
```

Becomes:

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

### `align-items`: the `valign` attribute

`flex-start` gives `top`, `center` gives `middle`, `flex-end` gives `bottom`.

The subtle case is `stretch`, the default value: all columns have the same height. A table cell is always as tall as its row. So the **background and the border go on the cell**, not on a table inside it.

```html
<div style="display: flex">
  <div style="flex: 1; padding: 8px; background: #eeeeee">Short</div>
  <div style="flex: 1; padding: 8px">Long<br>text</div>
</div>
```

Becomes:

```html
<table … width="100%">
  <tr>
    <td width="300" valign="top" bgcolor="#eeeeee" style="width:300px;background-color:#eeeeee">
      <table … width="100%">
        <tr>
          <td style="padding:8px">
            <div style="margin:0;…">Short</div>
          </td>
        </tr>
      </table>
    </td>
    <td width="300" valign="top" style="width:300px">
      <table … width="100%">
        <tr>
          <td style="padding:8px">
            <div style="margin:0;…">Long<br>text</div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
```

The gray background goes all the way down, even if its text is shorter. The `padding` stays on a table inside: in a same row, old Outlook gives every cell the largest vertical `padding`.

### `flex-direction: column`: blocks below one another

`gap` becomes a vertical space. A vertical space is always a small empty table: margins are not reliable everywhere.

```html
<div style="display: flex; flex-direction: column; gap: 16px">
  <div>Top</div>
  <div>Bottom</div>
</div>
```

Becomes:

```html
<div style="margin:0;…">Top</div>
<table … width="100%"><tr><td height="16" style="height:16px;font-size:0;line-height:16px">&nbsp;</td></tr></table>
<div style="margin:0;…">Bottom</div>
```

With `align-items: center`, each item becomes a centered table, as wide as its content.

### `flex-wrap: wrap`

A line is filled as long as the items fit, then another one starts. Each line is a table. Here, two items take 250 + 16 + 250 = 516 px, and the third one no longer fits:

```html
<div style="display: flex; flex-wrap: wrap; gap: 16px">
  <div style="width: 250px">A</div>
  <div style="width: 250px">B</div>
  <div style="width: 250px">C</div>
</div>
```

Becomes:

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

Below 516 px, even two items no longer fit: they all go below one another.

To find this width, postier cuts the lines again for narrower and narrower screens, until the result changes. Columns in `%` shrink with the row, so they never stack by themselves: only a media query can do it, such as `col-md-6` in Bootstrap.

### Negative margins on a row

Most frameworks build their columns this way: each one has 12 px on both sides, and the row has margins of −12 px to hide the space at the two ends. An email can't go out of its parent, so postier **takes that space off the first and last columns** instead:

```html
<style>
  .row { display: flex; margin: 0 -12px }
  .col { width: 50%; padding: 0 12px; box-sizing: border-box }
</style>
<div class="row"><div class="col">A</div><div class="col">B</div></div>
```

Becomes:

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

A block with negative margins at the top, at the bottom or on the sides of its parent works too, such as the header of a card that touches its edges: the padding of the parent goes to its children. Everywhere else, a negative margin is an error.

### `display: grid`

1. **Read the columns**: `1fr 2fr`, `repeat(3, 1fr)`, `minmax(200px, 1fr)`, `repeat(auto-fit, …)`.
2. **Compute their width**: fixed sizes first, then `auto` (from the content), then the `fr` columns share the rest.
3. **Place the items** from left to right, following `grid-column: span 2` or `grid-column: 1 / 3`.
4. **Each row of the grid becomes a table**. An item on two columns gets the width of both, plus the `gap` between them.

```html
<div style="display: grid; grid-template-columns: 1fr 2fr; gap: 12px">
  <div>A</div>
  <div>B</div>
  <div style="grid-column: span 2">C</div>
</div>
```

Becomes:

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

600 − 12 = 588, to share in three parts of 196: one for A, two for B. C takes everything: 196 + 12 + 392 = 600.

**With `auto-fit`**, the width decides the number of columns. For columns of at least 160 px with 12 px between them, as many as possible are used: 3 columns need 504 px, 4 would need 676. And below 504 px, everything stacks:

```html
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px">
  <div>A</div>
  <div>B</div>
  <div>C</div>
</div>
```

Becomes:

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

### Normal blocks and their margins

Blocks follow one another, and their margins become spaces. On the web, **two margins that touch merge**: only the largest one counts. Postier does the same, even through a parent without `padding` nor border. Inside a `flex` or a `grid`, margins don't merge.

```html
<h2 style="margin: 0 0 8px">Title</h2>
<p style="margin: 12px 0 0">Text</p>
```

Becomes:

```html
<h2 style="margin:0;font-family:Times, serif;font-size:24px;font-weight:bold;color:#000000">Title</h2>
<table … width="100%"><tr><td height="12" style="height:12px;font-size:0;line-height:12px">&nbsp;</td></tr></table>
<p style="margin:0;…">Text</p>
```

8 and 12 touch: 12 is left.

### `padding`, `background`, `border`, `width`

As soon as a box has a background, a border, some `padding` or its own width, it becomes a **frame**: a table with a single cell. Without any of these, a `<div>` disappears, and only its content stays.

`box-sizing` is followed: with `content-box`, the `padding` is added to `width`; with `border-box`, it is included.

```html
<div style="max-width: 400px; margin: 0 auto; padding: 16px; background: #eef">Hello</div>
```

Becomes:

```html
<!--[if mso]><table role="presentation" align="center" width="432" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table … width="100%" style="max-width:432px;margin:0 auto">
  <tr>
    <td bgcolor="#eeeeff" style="background-color:#eeeeff;padding:16px">
      <div style="margin:0;…">Hello</div>
    </td>
  </tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
```

The width is written **twice**: `max-width` for modern clients, and a table with a fixed width that only old Outlook can see. Here, 400 + 2 × 16 = 432.

### Text

Each text carries **its whole style**: font, size, color, line height. Tables don't always pass these values on, so nothing relies on inheritance. Inside a sentence, an element only writes what differs from the text around it.

```html
<p style="margin: 0; line-height: 1.5">A <b style="color: red">word</b> and a <a href="https://example.com">link</a></p>
```

Becomes:

```html
<p style="margin:0;font-family:Times, serif;font-size:16px;line-height:24px;mso-line-height-rule:exactly;color:#000000">A <b style="color:red">word</b> and a <a href="https://example.com" style="color:#0000ee;text-decoration:underline">link</a></p>
```

- `line-height: 1.5` becomes `24px`, with `mso-line-height-rule: exactly`, or Outlook reads it as a minimum.
- The color and the underline of a link are always written, because each client has its own.
- A `<span>` that changes nothing disappears.

### Buttons

A link with a background or some `padding` is a button. Old Outlook ignores the `padding` of a link, so the background goes on a **cell**, and `mso-padding-alt` gives the space to Outlook.

```html
<a href="https://example.com" style="display: inline-block; padding: 12px 24px; background: #7c3aed; color: white; border-radius: 8px">See</a>
```

Becomes:

```html
<table …>
  <tr>
    <td align="left" bgcolor="#7c3aed" style="background-color:#7c3aed;border-radius:8px;mso-padding-alt:12px 24px"><a href="https://example.com" style="display:inline-block;font-family:Times, serif;font-size:16px;color:white;text-align:left;text-decoration:underline;padding:12px 24px">See</a></td>
  </tr>
</table>
```

A height (`min-height: 40px`) becomes `padding` above and below the text, because a link has no height in old Outlook.

### A link around a block

An `<a>` around a whole card does not work everywhere, because some clients don't accept a table inside a link. So postier **repeats the link** on each text and each image of the card. The background between the texts is not clickable.

```html
<a href="https://example.com" style="display: block; color: #222222; text-decoration: none">
  <h3 style="margin: 0">Notebook</h3>
  <p style="margin: 0">€12</p>
</a>
```

Becomes:

```html
<h3 style="margin:0;font-family:Times, serif;font-size:18.72px;font-weight:bold;color:#222222"><a href="https://example.com" style="color:#222222;text-decoration:none">Notebook</a></h3>
<p style="margin:0;font-family:Times, serif;font-size:16px;color:#222222"><a href="https://example.com" style="color:#222222;text-decoration:none">€12</a></p>
```

### Images

The `width` attribute is required: without it, old Outlook shows the image at its real size. With `width: 100%` and `max-width`, it shrinks on phones.

```html
<img src="https://example.com/photo.jpg" alt="A table" width="300" style="display: block">
```

Becomes:

```html
<img src="https://example.com/photo.jpg" alt="A table" width="300" style="display:block;width:100%;max-width:300px;height:auto;border:0">
```

### Lists and tables of data

`<ul>`, `<ol>` and `<table>` already work in emails. They stay as they are, with their style on each element. A list with `list-style: none` is usually a layout: it is translated like a `<div>`.

```html
<ul style="margin: 0; padding-left: 24px">
  <li>One</li>
  <li>Two</li>
</ul>
```

Becomes:

```html
<ul style="margin:0;padding:0 0 0 24px;list-style-type:disc"> <li style="…;text-align:left">One</li> <li style="…;text-align:left">Two</li> </ul>
```

Inside a bulleted list or a table, `flex` and `grid` are refused.

### The preview text

If the first element of the page is hidden (`hidden` or `display: none`), its text becomes the preview that inboxes show after the subject.

## 7. Phones and dark mode

Media queries are understood, such as `@media (max-width: 480px)`, `(min-width: …)` or `(prefers-color-scheme: dark)`.

Postier computes the style of the page **once per screen**, then compares:

```mermaid
flowchart LR
  P["Page"] --> D["Style on a<br>large screen"]
  P --> M["Style at<br>480 px"]
  P --> N["Style in<br>dark mode"]
  D --> H["Written on<br>each element"]
  D & M --> C1["Differences"] --> S["Classes in<br>a style with @media"]
  D & N --> C2["Differences"] --> S
```

An element that changes gets a class, and only the difference is written:

```html
<style>
  .row { display: flex; gap: 20px }
  .row div { flex: 1 }
  @media (max-width: 480px) {
    .row { flex-direction: column; gap: 8px }
  }
</style>
<div class="row"><div>One</div><div>Two</div></div>
```

Becomes:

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
      <div style="margin:0;…">One</div>
    </td>
    <td width="20" class="p2" style="width:20px;font-size:0;line-height:0">&nbsp;</td>
    <td width="290" valign="top" class="p1" style="width:290px">
      <div style="margin:0;…">Two</div>
    </td>
  </tr>
</table>
```

- `display: block` on a cell moves it below the previous one: this is how columns stack. The empty cell of the `gap` becomes a vertical space.
- `!important` is required: without it, the style written on the element would always win.
- Two elements that change in the same way share the same class. This keeps the `<style>` short, and Gmail only accepts 16 KB of it.

A "mobile first" page, with `min-width`, gives the same result: postier always starts from the large screen.

### What can change from one screen to another

- a row or a grid that stacks;
- the text: size, color, alignment, line height;
- the background, the border and the `padding`;
- `display: none`, to hide an element.

The rest stays the same on every screen, with a warning: the margins between blocks, `justify-content`, and a number of columns that goes from 4 to 2 (they go to one column).

### Dark mode

It works the same way, with `light-dark()` or a media query:

```html
<style>
  :root { color-scheme: light dark }
  p { margin: 0; color: light-dark(#222222, #eeeeee) }
</style>
<p>Good evening</p>
```

Becomes:

```html
<style>
  @media (prefers-color-scheme: dark) {
    .p1{color:#eeeeee!important}
  }
</style>
<p class="p1" style="margin:0;font-family:Times, serif;font-size:16px;color:#222222">Good evening</p>
```

Gmail and Yahoo don't read this media query: there, the email keeps its light colors, or the client changes them in its own way.

### Without a media query

**Nothing stacks**, as on the web: the columns shrink. To stack without a media query, use `flex-wrap: wrap` or `repeat(auto-fit, …)`.

When a row mixes fixed and flexible parts (an icon and a text), a `width: auto` class on the flexible parts makes them shrink first. This is the `p1` you can see in several examples.

## 8. Step 4: writing the email

The generator (`src/generate.ts`) decides nothing: each shape of the mail model has its HTML.

| Shape | HTML |
|---|---|
| `text` | `<p>`, `<h1>` or `<div>`, with its whole style |
| `image` | `<img>` with its width |
| `button` | A colored cell around an `<a>` |
| `spacer` | An empty table with an exact height |
| `frame` | A table with one cell |
| `columns` | A table with one row, and a `<td>` for each cell |
| `raw` | A list or a table of data, already written |

Around all this, the envelope is always the same. Here is a whole email, with nothing removed:

```html
<body style="background: #f4f4f5"><p style="margin: 0">Hello</p></body>
```

The whole mail:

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
              <p style="margin:0;font-family:Times, serif;font-size:16px;color:#000000">Hello</p>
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

This is where the tricks for old Outlook are hidden:

| Trick | Why |
|---|---|
| `<!--[if mso]> … <![endif]-->` | HTML that only old Outlook reads |
| `role="presentation"` | Screen readers don't announce a "table" |
| `cellpadding="0" cellspacing="0" border="0"` | Removes the default spaces |
| `bgcolor` as well as `background-color` | Read by the oldest clients |
| `font-size: 0; line-height: 0` in empty cells | Otherwise, an empty cell keeps the height of a line of text |
| `<o:PixelsPerInch>96` | Keeps Outlook from enlarging everything on some screens |
| An outer table at 100% | Carries the background of the window |

## 9. Errors and warnings

Postier never breaks an email silently.

- **Error**: the layout would be wrong. `translate()` throws a `PostierError` that lists **all** the problems, with the file and the line.
- **Warning**: a detail is lost, but the layout stays right. It is sent to `onWarning`.

```html
<style>
  .menu { float: left }
  p { transition: color 1s }
</style>
<p>Hello</p>
<div class="menu">Menu</div>
<form></form>
```

Prints:

```
error    mail.html:2: "float: left" is not supported: use flex
error    mail.html:7: <form> does not work in a mail: link to a page with the form
```

When there is an error, warnings are not shown: what blocks comes first. Here, the one about `transition` will appear once both errors are fixed.

CSS that applies to no element is not checked: you can reuse a larger stylesheet.

## 10. Every property

### Translated

| Property | Becomes |
|---|---|
| `display: flex`, `flex-direction`, `flex-wrap`, `order` | A table for each line, or blocks below one another |
| `flex`, `flex-grow`, `flex-shrink`, `flex-basis` | The width of the cells |
| `gap`, `row-gap`, `column-gap` | Empty cells or lines |
| `justify-content` | Empty cells |
| `align-items`, `align-self` | `valign`, or a centered table in a column |
| `display: grid`, `grid-template-columns`, `grid-column` | A table for each row of the grid |
| `justify-items`, `justify-self` | An aligned table in the cell |
| `width`, `min-width`, `max-width`, `box-sizing` | Widths in pixels |
| `height`, `min-height` | The height of the cell |
| `margin`, `padding` | Empty spaces, and the `padding` of cells |
| `background`, `border` | The style of the cell, with `bgcolor` |
| `color`, `font`, `line-height`, `letter-spacing`, `text-align`, `text-transform`, `text-decoration`, `white-space` | The style of each text |
| Variables, `calc()`, `min()`, `max()`, `clamp()` | Computed values |

### Copied as they are

Clients that don't know them ignore them, without breaking the layout: `border-radius`, `box-shadow`, `text-shadow`, `opacity`, `overflow`, and gradients (their first color is the fallback background).

### Refused

| CSS | Instead |
|---|---|
| `position: absolute`, `fixed`, `sticky` | `flex` or `grid` |
| `float` | `flex` |
| `transform` | An image |
| `grid-template-areas`, `grid-row`, `grid-auto-flow: dense` | `grid-column` |
| Negative margins, except to cancel a `padding` | Rework the spacing |
| `vw`, `vh` (`vw` is fine in a font size) | `%` or `px` |
| `direction: rtl`, `dir="rtl"` | Not possible yet |

### Ignored, with a warning

`transition`, `animation`, `:hover`, `::before`, `::after`, `filter`, `object-fit`, `z-index`, `max-height`…

Rules that depend on the reader, such as `:focus` or `@media (forced-colors: active)`, never apply.

### Ignored silently

Those with almost no visible effect in an email, such as `cursor`, `user-select`, `text-rendering`, and prefixed properties such as `-webkit-…`. The list is `SILENT`, in `src/defaults.ts`.

## 11. Limits

- **Rounded corners and shadows**: missing in old Outlook.
- **Estimated text widths**: with a font very different from Arial, an item whose size depends on its text can be a few pixels off. Old Outlook also ignores `white-space: nowrap`: if the estimate is too short, the text wraps there.
- **`%` and columns that don't stack on phones**: the values are computed for 600 px, then shrunk by the client. It is close to the web, but not identical.
- **Gmail with an account that is not from Google** (mobile app): it removes `<style>`, so the columns don't stack. The email stays readable, only smaller.
- **Dark mode**: ignored by Gmail and Yahoo.
- **Gmail cuts emails over 102 KB**: postier warns you.
- **Showing on phones an element hidden on large screens** is not possible.
- **Right-to-left languages** (Arabic, Hebrew): not possible yet.

## 12. Why these choices

**Two models rather than one.** The HTML could be changed in place, but then each rule would have to understand what the previous one left. With two models, a rule reads web and writes mail, and never sees the others.

**Writing the page in HTML and CSS, not in a new language.** Tools such as MJML have their own tags to learn. Postier starts from what you already know, and you can open your page in a browser at any time.

**Computing, rather than asking a browser.** A real Chromium would measure the text exactly. But it would have to be installed wherever emails are sent, to gain a few pixels. Postier prefers to estimate, and only uses Chromium in its tests.

**An error rather than a bad email.** An email can't be fixed once sent. It is better to stop before.

**A pure function.** `translate()` reads neither the disk nor the network: the same page always gives the same email. It is easy to test, and works wherever there is JavaScript.

**Not rewriting the parsers.** Reading HTML and CSS is a job that is already done very well:

| Package | Role |
|---|---|
| `parse5` | Reads HTML like a browser, even when badly closed |
| `css-tree` | Reads CSS |
| `css-select` | Tells whether an element matches a selector |

Everything else (cascade, units, colors, layout) is written in postier.

## 13. Adding a rule

The package is in `packages/postier/` of the repository: the paths of this page start there.

| File | Role |
|---|---|
| `src/css.ts` | Reading stylesheets, selectors and media queries |
| `src/style.ts` | The cascade, the shorthands, and what is refused |
| `src/defaults.ts` | The styles of browsers, and the list of known properties |
| `src/values.ts` | Units and colors |
| `src/web.ts` | The web model |
| `src/measure.ts` | The estimated width of texts |
| `src/rules/` | The rules: `flow` (blocks), `flex`, `grid`, `columns` (cells), `box`, `text`, `raw` (lists and tables), `sizes` (computations) |
| `src/mail.ts` | The mail model |
| `src/generate.ts` | The final HTML |
| `src/translate.ts` | The sequence of the four steps |
| `src/file.ts`, `src/cli.ts` | Reading files, and the command line |

To add a property:

1. add it to `SUPPORTED` in `src/defaults.ts` (or to `INHERITED` if children receive it), and to `INITIAL` in `src/style.ts` if it has a default value;
2. if it is a shorthand, write it in `expand()`;
3. read it in the right rule with `style.get()` or `style.px()`;
4. add a test, and a case in `test/pages/` to compare it with the browser;
5. run `bun run docs` if an example of the documentation changes.

Take `text-transform`. Children receive it, so it goes in `INHERITED`. Its starting value is `none`, to put in `INITIAL`. It is a text style, so one line is enough in `textCss()`, in `src/rules/text.ts`:

```ts
'text-transform': style.get('text-transform'),
```

The rest comes for free: the cascade, the variables, and even the change on phones, because `vary()` compares what `textCss()` returns on each screen.

## 14. How it is checked

```mermaid
flowchart LR
  P["test/pages/*.html<br>test/frameworks/*.html"] --> C1["Chromium"]
  P --> T(["postier"]) --> C2["Chromium"]
  C1 --> W1["position of<br>each word"]
  C2 --> W2["position of<br>each word"]
  W1 & W2 --> Q{"Same?"}
```

- **`bun run compare`**: the most important test, shown in the diagram. Each page is displayed next to its email, and **the position of each word is compared**. On a large screen, they must all be in the same place, within 2 or 3 pixels. On a phone, no word may be missing or stick out, and what goes below on the page must go below in the email. This includes a page for each of [these CSS frameworks](guide.md#with-a-css-framework), in `test/frameworks/`.
- **`bun test`**: the computations, the rules, the cascade and the errors. It also checks this documentation: its examples, its links, and that both languages have the same structure.

Old Outlook can't be installed in a CI. The result was checked with a simulator (`@hyper-elements/email-clients`), **not with the real software yet**. Before sending an important email, do a test send.
