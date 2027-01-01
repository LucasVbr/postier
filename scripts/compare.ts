/**
 * Shows each page of test/pages and its mail in Chromium, and compares the position of every word.
 * `bun run compare` needs a browser: `bunx playwright install chromium`.
 */
import {chromium} from 'playwright';
import {translate} from '../src/index.ts';

type Word = {text: string; x: number; y: number; style: string};

const PAGES = new URL('../test/pages/', import.meta.url).pathname;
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
    const words: {text: string; x: number; y: number; style: string}[] = [];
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
        if (box.width > 0) words.push({text: match[0], x: box.x, y: box.y, style: `${fontSize} ${fontWeight}`});
      }
    }
    return {words, overflows: document.documentElement.scrollWidth > innerWidth};
  });
  await tab.close();
  // In reading order: the mail may not have the same order in its code
  result.words.sort((a, b) => (Math.abs(a.y - b.y) > 12 ? a.y - b.y : a.x - b.x));
  return result;
}

const moved = (a: Word, b: Word) => a.text !== b.text || a.style !== b.style || Math.abs(a.x - b.x) > 2 || Math.abs(a.y - b.y) > 3;

for (const name of [...new Bun.Glob('*.html').scanSync(PAGES)].sort()) {
  const html = await Bun.file(PAGES + name).text();
  const mail = translate(html);

  for (const [screen, width] of Object.entries(SCREENS)) {
    const [page, result] = [await read(html, width, true), await read(mail, width, false)];
    const problems: string[] = [];
    if (result.overflows && !page.overflows) problems.push('the mail is wider than the screen');
    if (page.words.length !== result.words.length) problems.push(`${page.words.length} words in the page, ${result.words.length} in the mail`);
    else if (screen === 'desktop') {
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
