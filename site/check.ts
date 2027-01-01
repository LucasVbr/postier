/** Every link of the built site must lead somewhere */
const DIST = new URL('./dist/', import.meta.url).pathname;
const BASE = '/postier/';

const problems: string[] = [];
const pages = [...new Bun.Glob('**/index.html').scanSync(DIST)];
for (const page of pages) {
  const html = await Bun.file(DIST + page).text();
  for (const [, url] of html.matchAll(/(?:href|src)="((?:\/|#)[^"]*)"/g)) {
    const [path, anchor] = url!.split('#');
    const file = path ? DIST + path.slice(BASE.length) + (path.endsWith('/') ? 'index.html' : '') : DIST + page;
    const isMissing = (path && !path.startsWith(BASE)) || !(await Bun.file(file).exists());
    if (isMissing || (anchor && !(await Bun.file(file).text()).includes(`id="${decodeURIComponent(anchor)}"`))) problems.push(`${page}: ${url}`);
  }
}
if (problems.length > 0) {
  console.error(`Broken links:\n${[...new Set(problems)].join('\n')}`);
  process.exit(1);
}
console.log(`${pages.length} pages, no broken link`);
