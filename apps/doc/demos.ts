/** Translates each page of packages/postier/test/frameworks, for the demos of the site */
import {cp, mkdir, rm} from 'node:fs/promises';
import {readPage} from '../../packages/postier/scripts/page.ts';
import {translateFile} from '../../packages/postier/src/file.ts';
import {describe} from '../../packages/postier/src/problems.ts';
import {DEMOS} from './src/texts.ts';

const ROOT = new URL('../../', import.meta.url).pathname;
const FILES = `${ROOT}apps/doc/public/demos/files/`;

/** The page is as wide as the mail, as if it was designed for it */
const FIT = '<style>html body { margin: 0 auto !important; max-width: 600px; box-sizing: border-box }</style></head>';

await rm(FILES, {recursive: true, force: true});
await mkdir(FILES, {recursive: true});
await cp(`${ROOT}docs/favicon.svg`, `${ROOT}apps/doc/public/favicon.svg`);

const demos = await Promise.all(DEMOS.map(async ({id}) => {
  const file = `${ROOT}packages/postier/test/frameworks/${id}.html`;
  const warnings: string[] = [];
  const mail = await translateFile(file, {onWarning: (problem) => warnings.push(describe(problem).replace(/^(\.\.\/)*node_modules\//, ''))});
  await Bun.write(`${FILES}${id}-page.html`, (await readPage(file)).replace('</head>', () => FIT));
  await Bun.write(`${FILES}${id}-mail.html`, mail);
  return {id, warnings, size: (new TextEncoder().encode(mail).length / 1024).toFixed(1), source: await Bun.file(file).text()};
}));
await Bun.write(`${ROOT}apps/doc/src/demos.json`, JSON.stringify(demos, null, 2));
console.log(`${demos.length} demos translated`);
