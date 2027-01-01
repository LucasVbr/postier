# @lucasvbr/postier

Write emails like web pages. Postier translates flexbox, grid and modern CSS into the tables that every email client understands, even old Outlook.

[Website](https://projects.lucasvbr.dev/postier/) · [GitHub](https://github.com/LucasVbr/postier)

```html
<div style="display: flex; gap: 24px">
  <div style="flex: 1">Left</div>
  <div style="flex: 1">Right</div>
</div>
```

becomes a table with cells of 288, 24 and 288 pixels.

## Install

```bash
bun add --dev @lucasvbr/postier    # or: npm install --save-dev @lucasvbr/postier
```

## Usage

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

Postier never breaks a mail silently. What has no equivalent is an error, with its file and line:

```
mail.css:12: "position: absolute" is impossible in a mail: use flex or grid
```

## Documentation

On the website, in English and in French, with a demo for each CSS framework:

- [Guide](https://projects.lucasvbr.dev/postier/guide/): options, recipes, what each client shows
- [How it works](https://projects.lucasvbr.dev/postier/translation/): the translation, step by step
- [Demos](https://projects.lucasvbr.dev/postier/demos/): Bootstrap, Bulma, Pico, Tailwind and others

## License

MIT
