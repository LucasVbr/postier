/** Builds the website in site/dist: the documentation in both languages, and the demos. `bun run site` */
import {cp, mkdir, rm} from 'node:fs/promises';
import {Marked} from 'marked';
import {createHighlighter} from 'shiki';
import {readPage, readSheet} from '../scripts/page.ts';
import {translateFile} from '../src/file.ts';
import {describe} from '../src/problems.ts';
import {DEMOS, LANGUAGES, type Language, type PageName} from './content.ts';

const ROOT = new URL('../', import.meta.url).pathname;
const DIST = `${ROOT}site/dist/`;
/** The site lives in a folder of its domain: https://projects.lucasvbr.dev/postier/ */
const BASE = '/postier/';

await rm(DIST, {recursive: true, force: true});
await mkdir(DIST, {recursive: true});

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** The address that GitHub gives to a title, so that the same links work in both places */
const slug = (title: string) => title.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');

// Files that every page uses
const scripts = await Bun.build({entrypoints: [`${ROOT}site/client.ts`], outdir: `${DIST}assets`, naming: '[name]-[hash].[ext]', target: 'browser', splitting: true, minify: true});
const script = scripts.outputs.find(({kind}) => kind === 'entry-point')!.path.split('/').at(-1)!;
const css = await readSheet('./site.css', `${ROOT}site/build.ts`);
const style = `site-${Bun.hash(css).toString(36)}.css`;
await Bun.write(`${DIST}assets/${style}`, css);
await cp(`${ROOT}node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2`, `${DIST}assets/instrument-sans.woff2`);
await cp(`${ROOT}docs/favicon.svg`, `${DIST}favicon.svg`);

const highlighter = await createHighlighter({themes: ['github-light', 'github-dark'], langs: ['html', 'css', 'ts', 'js', 'bash', 'xml']});
const highlight = (code: string, lang = '') =>
  highlighter.codeToHtml(code, {
    lang: highlighter.getLoadedLanguages().includes(lang) ? lang : 'text',
    themes: {light: 'github-light', dark: 'github-dark'},
    defaultColor: 'light-dark()',
  });

/** Where each page is, in each language */
const address = (language: Language, page: PageName) => `${BASE}${LANGUAGES[language].folder}${LANGUAGES[language].pages[page].path}`;
const FILES: Record<string, [Language, PageName]> = {
  'en/guide.md': ['en', 'guide'], 'en/translation.md': ['en', 'translation'],
  'fr/guide.md': ['fr', 'guide'], 'fr/traduction.md': ['fr', 'translation'],
};

function layout(language: Language, page: PageName, content: string, side = ''): string {
  const {pages, texts} = LANGUAGES[language];
  const other: Language = language === 'en' ? 'fr' : 'en';
  const link = (name: PageName) => `<a href="${address(language, name)}"${name === page ? ' aria-current="page"' : ''}>${pages[name].menu}</a>`;
  return `<!doctype html>
<html lang="${language}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${pages[page].title}</title>
  <meta name="description" content="${escape(pages[page].description)}">
  <link rel="icon" href="${BASE}favicon.svg" type="image/svg+xml">
  <link rel="alternate" hreflang="${other}" href="${address(other, page)}">
  <link rel="preload" href="${BASE}assets/instrument-sans.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${BASE}assets/${style}">
  <script type="module" src="${BASE}assets/${script}"></script>
</head>
<body>
  <a class="skip" href="#content">${texts.skip}</a>
  <header class="top">
    <a class="brand" href="${address(language, 'home')}"><svg viewBox="5 5 56 56" width="28" height="28" aria-hidden="true">${logo}</svg>postier</a>
    <nav aria-label="${texts.menu}">${link('guide')}${link('translation')}${link('demos')}</nav>
    <a class="language" href="${address(other, page)}" lang="${other}" hreflang="${other}">${LANGUAGES[other].name}</a>
  </header>
  <div class="page page--${page}">
    ${side}
    <main id="content">
${content}
    </main>
  </div>
</body>
</html>
`;
}
const logo = /<path[^>]*>/.exec(await Bun.file(`${ROOT}docs/icon-light.svg`).text())![0];

const write = (language: Language, page: PageName, html: string) => Bun.write(`${DIST}${address(language, page).slice(BASE.length)}index.html`, html);

// The documentation
for (const [file, [language, page]] of Object.entries(FILES)) {
  const titles: {id: string; text: string}[] = [];
  const marked = new Marked({
    renderer: {
      heading({tokens, depth}) {
        const html = this.parser.parseInline(tokens);
        const id = slug(html.replace(/<[^>]*>/g, '').replace(/&#39;/g, "'").replace(/&\w+;/g, ''));
        if (depth === 2) titles.push({id, text: html});
        return depth === 1 ? `<h1>${html}</h1>\n` : `<h${depth} id="${id}"><a class="anchor" href="#${id}">${html}</a></h${depth}>\n`;
      },
      code: ({text, lang}) => (lang === 'mermaid' ? `<div class="mermaid">${escape(text)}</div>\n` : highlight(text, lang)),
      table(token) {
        const row = (cells: typeof token.header, tag: string) => `<tr>${cells.map((cell) => `<${tag}>${this.parser.parseInline(cell.tokens)}</${tag}>`).join('')}</tr>`;
        return `<div class="pastel-table-scroll" role="region" tabindex="0"><table class="pastel-table"><thead>${row(token.header, 'th')}</thead><tbody>${token.rows.map((cells) => row(cells, 'td')).join('')}</tbody></table></div>\n`;
      },
      link({href, tokens}) {
        const [path, anchor] = href.split('#');
        const target = path?.endsWith('.md') ? FILES[new URL(path, `file:///${file}`).pathname.slice(1)] : undefined;
        if (path?.endsWith('.md') && !target) throw new Error(`docs/${file}: "${href}" is not on the site`);
        const url = target ? address(...target) + (anchor ? `#${anchor}` : '') : href;
        return `<a class="pastel-link" href="${url}">${this.parser.parseInline(tokens)}</a>`;
      },
    },
  });
  // The links between languages and the summary are in the menus
  const text = (await Bun.file(`${ROOT}docs/${file}`).text()).replace(/^.*(English|Français).*·.*\n/m, '').replace(/^(\d+\. \[.*\]\(#.*\)\n)+/m, '');
  const html = await marked.parse(text);
  const {texts} = LANGUAGES[language];
  const list = titles.map(({id, text}) => `<li><a href="#${id}">${text}</a></li>`).join('');
  const side = `<nav class="summary" aria-label="${texts.summary}"><details open><summary>${texts.summary}</summary><ul>${list}</ul></details></nav>`;
  await write(language, page, layout(language, page, html, side));
}

// The demos: each page and its mail, as two files shown side by side
/** The page is as wide as the mail, as if it was designed for it */
const FIT = '<style>html body { margin: 0 auto !important; max-width: 600px; box-sizing: border-box }</style></head>';
const demos = await Promise.all(DEMOS.map(async (demo) => {
  const file = `${ROOT}test/frameworks/${demo.id}.html`;
  const warnings: string[] = [];
  const mail = await translateFile(file, {onWarning: (problem) => warnings.push(describe(problem).replace(/^(\.\.\/)*node_modules\//, ''))});
  await Bun.write(`${DIST}demos/files/${demo.id}-page.html`, (await readPage(file)).replace('</head>', () => FIT));
  await Bun.write(`${DIST}demos/files/${demo.id}-mail.html`, mail);
  return {...demo, warnings, size: `${(new TextEncoder().encode(mail).length / 1024).toFixed(1)}`, source: highlight(await Bun.file(file).text(), 'html')};
}));

const frames = (id: string, {texts}: (typeof LANGUAGES)[Language]) => `<div class="frames" data-demo="${id}">
  <figure><figcaption>${texts.page} <a class="pastel-link" href="${BASE}demos/files/${id}-page.html">${texts.open}</a></figcaption><div class="window"><iframe src="${BASE}demos/files/${id}-page.html" title="${texts.page}" tabindex="-1" loading="lazy"></iframe></div></figure>
  <figure><figcaption>${texts.mail} <a class="pastel-link" href="${BASE}demos/files/${id}-mail.html">${texts.open}</a></figcaption><div class="window"><iframe src="${BASE}demos/files/${id}-mail.html" title="${texts.mail}" tabindex="-1" loading="lazy"></iframe></div></figure>
</div>`;

const screens = ({texts}: (typeof LANGUAGES)[Language]) => `<fieldset class="screens"><legend>${texts.screen}</legend>
  <label><input type="radio" name="screen" value="computer" checked> ${texts.computer}</label><label><input type="radio" name="screen" value="phone"> ${texts.phone}</label>
</fieldset>`;

for (const language of Object.keys(LANGUAGES) as Language[]) {
  const site = LANGUAGES[language];
  const {texts} = site;

  await write(language, 'demos', layout(language, 'demos', `<h1>${site.pages.demos.menu}</h1>
<p class="lead">${texts.demosIntro}</p>
<div class="tools">
  <nav class="choices" aria-label="${texts.choice}">${demos.map(({id, name}) => `<a href="#${id}">${name}</a>`).join('')}</nav>
  ${screens(site)}
</div>
${demos.map((demo) => `<section class="demo" id="${demo.id}">
  <h2>${demo.name}</h2>
  <p>${demo.text[language]} <span class="muted">${texts.size(demo.size)}</span></p>
  ${frames(demo.id, site)}
  <details><summary>${texts.source}</summary>${demo.source}</details>
  ${demo.warnings.length > 0 ? `<details><summary>${texts.warnings(demo.warnings.length)}</summary><p>${texts.warningsIntro}</p><ul class="warnings">${demo.warnings.map((warning) => `<li><code>${escape(warning)}</code></li>`).join('')}</ul></details>` : `<p class="muted">${texts.noWarning}</p>`}
</section>`).join('\n')}`));

  await write(language, 'home', layout(language, 'home', `<h1>${texts.headline}</h1>
<p class="lead">${texts.lead}</p>
<p class="actions"><a class="pastel-button pastel-button--primary" href="${address(language, 'guide')}">${texts.start}</a> <a class="pastel-button pastel-button--outline" href="${address(language, 'demos')}">${texts.seeDemos}</a></p>
${screens(site)}
${frames('pastel', site)}
<div class="points">${texts.points.map(([title, text, page, more]) => `<div><h2>${title}</h2><p>${text}</p><p><a class="pastel-link" href="${address(language, page)}">${more}</a></p></div>`).join('')}</div>`));
}

// Every link of the site must lead somewhere
const problems: string[] = [];
const pages = [...new Bun.Glob('**/index.html').scanSync(DIST)];
for (const page of pages) {
  const html = await Bun.file(DIST + page).text();
  for (const [, url] of html.matchAll(/(?:href|src)="((?:\/|#)[^"]*)"/g)) {
    const [path, anchor] = url!.split('#');
    const file = path ? DIST + path.slice(BASE.length) + (path.endsWith('/') ? 'index.html' : '') : DIST + page;
    if (!(await Bun.file(file).exists())) problems.push(`${page}: ${url}`);
    else if (anchor && !(await Bun.file(file).text()).includes(`id="${decodeURIComponent(anchor)}"`)) problems.push(`${page}: ${url}`);
  }
}
if (problems.length > 0) throw new Error(`Broken links:\n${problems.join('\n')}`);
console.log(`${pages.length} pages and ${demos.length} demos in site/dist`);
