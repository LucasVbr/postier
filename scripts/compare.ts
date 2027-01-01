/**
 * Shows each page of test/pages and test/frameworks, and its mail in Chromium, and compares the position of every word.
 * `bun run compare bootstrap` only shows the pages with this name.
 * `bun run compare` needs a browser: `bunx playwright install chromium`.
 */
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
import {translateFile} from '../src/file.ts';

type Word = {text: string; x: number; y: number; style: string; first: boolean};

const TEST = new URL('../test/', import.meta.url).pathname;
const IMAGE = '<svg xmlns="http://www.w3.org/2000/svg" width="464" height="240"><rect width="464" height="240" fill="#c96"/></svg>';
const SCREENS = {desktop: 1024, phone: 375};

const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH, args: process.env.CHROMIUM_PATH ? ['--no-sandbox', '--headless=new'] : []});
let failed = false;

async function read(html: string, width: number, isPage: boolean) {
  const tab = await browser.newPage({viewport: {width, height: 900}});
  await tab.route('http**', (route) => route.fulfill({contentType: 'image/svg+xml', body: IMAGE}));
  await tab.setContent(html);
  // The page gets the same width as the mail, and no margin
  if (isPage) await tab.addStyleTag({content: 'body { margin: 0 auto !important; max-width: 600px; box-sizing: border-box }'});

  const result = await tab.evaluate(() => {
    const words: {text: string; x: number; y: number; style: string; first: boolean}[] = [];
    let previous: Element | null = null;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      if (/^(STYLE|SCRIPT)$/.test(node.parentElement!.tagName)) continue;
      for (const match of node.data.matchAll(/[^\s\u00a0]+/g)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const box = range.getBoundingClientRect();
        const {fontSize, fontWeight} = getComputedStyle(node.parentElement!);
        if (box.width === 0) continue;
        let block = node.parentElement!;
        while (getComputedStyle(block).display === 'inline') block = block.parentElement!;
        words.push({text: match[0], x: box.x, y: box.y, style: `${fontSize} ${fontWeight}`, first: block !== previous});
        previous = block;
      }
    }
    return {words, overflows: document.documentElement.scrollWidth > innerWidth};
  });
  await tab.close();
  // In reading order: the mail may not have the same order in its code
  result.words.sort((a, b) => (Math.abs(a.y - b.y) > 12 ? a.y - b.y : a.x - b.x));
  return result;
}

// Everything is rounded to whole pixels in a mail, which adds up a little from top to bottom
const moved = (a: Word, b: Word) => a.text !== b.text || a.style !== b.style || Math.abs(a.x - b.x) > 2 || Math.abs(a.y - b.y) > 3 + a.y / 300;

/** The page with its stylesheets inside, since the browser does not look in npm packages */
async function readPage(file: string): Promise<string> {
  let html = await Bun.file(file).text();
  for (const [link, href] of html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)) {
    const css = await Bun.file(createRequire(file).resolve(href!)).text();
    html = html.replace(link, () => `<style>${css}</style>`);
  }
  return html;
}

const only = process.argv[2] ?? '';
for (const name of [...new Bun.Glob('{pages,frameworks}/*.html').scanSync(TEST)].filter((name) => name.includes(only)).sort()) {
  const html = await readPage(TEST + name);
  const mail = await translateFile(TEST + name);

  for (const [screen, width] of Object.entries(SCREENS)) {
    const [page, result] = [await read(html, width, true), await read(mail, width, false)];
    const problems: string[] = [];
    if (result.overflows && !page.overflows) problems.push('the mail is wider than the screen');
    if (page.words.length !== result.words.length) problems.push(`${page.words.length} words in the page, ${result.words.length} in the mail`);
    else if (screen === 'phone') {
      // Sizes can differ a little, but what goes below on the page must go below in the mail
      const below = (words: Word[], i: number) => words[i]!.y - words[i - 1]!.y > 12 && words[i]!.x - words[i - 1]!.x < 20;
      page.words.forEach((word, i) => {
        if (i > 0 && word.first && below(page.words, i) && !below(result.words, i)) problems.push(`"${word.text}" is below "${page.words[i - 1]!.text}", but not in the mail`);
      });
    } else {
      page.words.forEach((word, i) => {
        const other = result.words[i]!;
        if (moved(word, other)) problems.push(`"${word.text}" at ${Math.round(word.x)},${Math.round(word.y)}, but "${other.text}" at ${Math.round(other.x)},${Math.round(other.y)} in the mail`);
      });
    }
    console.log(`${problems.length === 0 ? 'ok    ' : 'FAILED'} ${name} on ${screen} (${page.words.length} words)`);
    for (const problem of problems.slice(0, 5)) console.log(`         ${problem}`);
    failed ||= problems.length > 0;
  }
}
await browser.close();
process.exitCode = failed ? 1 : 0;
