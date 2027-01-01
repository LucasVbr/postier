<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/icon-dark.svg">
  <img src="docs/icon-light.svg" alt="" width="72" height="72">
</picture>

# postier

Write emails like web pages. Postier translates flexbox, grid and modern CSS into the tables that every email client understands, even old Outlook.

[Website](https://projects.lucasvbr.dev/postier/) · [npm](https://www.npmjs.com/package/@lucasvbr/postier) · [GitHub](https://github.com/LucasVbr/postier)

```html
<div style="display: flex; gap: 24px">
  <div style="flex: 1">Left</div>
  <div style="flex: 1">Right</div>
</div>
```

becomes a table with cells of 288, 24 and 288 pixels.

## Usage

```bash
bun add --dev @lucasvbr/postier    # or: npm install --save-dev @lucasvbr/postier
```

```ts
import {translate} from '@lucasvbr/postier';
import {translateFile} from '@lucasvbr/postier/file';

// From a file: its <link rel="stylesheet"> are read too
const mail = await translateFile('welcome.html');

// From text, with the CSS in the page or next to it
const other = translate(html, {css});
```

Or from a terminal:

```bash
bunx @lucasvbr/postier welcome.html -o mail.html
```

| Option | Default | Description |
|---|---|---|
| `css` | | A stylesheet, read before the `<style>` tags of the page |
| `width` | `600` | Width of the mail in pixels |
| `onWarning` | | Called for each detail that will be lost, such as an animation |

`translate()` is pure: text in, text out. Only `translateFile()` reads files.

## What works

- `flex` and `grid`, with `gap`, alignments, wrapping and spans
- Margins, padding, borders, backgrounds and `box-sizing`, as in a browser
- CSS variables, `calc()`, nested rules, `@layer`, `@import`, `hsl()` and `oklch()`
- Media queries and `light-dark()`: columns that stack on phones, and dark mode
- Buttons, images, lists and tables of data
- CSS frameworks: Bootstrap, Bulma, Foundation, Pico, Tailwind and [others](docs/en/guide.md#with-a-css-framework)

Postier never breaks a mail silently. What has no equivalent is an error, with its file and line:

```
mail.css:12: "position: absolute" is impossible in a mail: use flex or grid
```

If you render your page with a template engine, translate the result. Placeholders such as `{{name}}` are kept as they are.

## Documentation

It is also a website, with a demo for each CSS framework: **[projects.lucasvbr.dev/postier](https://projects.lucasvbr.dev/postier/)**

| | English | Français |
|---|---|---|
| Write a mail: options, recipes, what each client shows | [Guide](docs/en/guide.md) | [Guide](docs/fr/guide.md) |
| How the translation works, step by step | [Translation](docs/en/translation.md) | [Traduction](docs/fr/traduction.md) |

## Development

| Command | Description |
|---|---|
| `bun test` | Run the tests |
| `bun run typecheck` | Check types |
| `bun run compare` | Compare the position of every word with the browser. Needs `bunx playwright install chromium` |
| `bun run docs` | Update the examples of the documentation |
| `bun run site:dev` | Work on the website, made with [Starlight](https://starlight.astro.build) |
| `bun run site` | Build it in `apps/doc/dist`. `bun run site:serve` shows the result |
| `bun run build` | Build the package for Node |

## License

MIT
