import {afterAll, beforeAll, expect, test} from 'bun:test';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {translateFile} from '../src/file.ts';

let folder: string;
const page = (name: string) => path.join(folder, name);

beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'postier-'));
  await mkdir(page('css'));
  await writeFile(page('css/a.css'), 'p { color: red }\n\n.bad { position: fixed }');
  await writeFile(page('css/b.css'), 'p { color: blue }');
});
afterAll(() => rm(folder, {recursive: true}));

test('reads the stylesheets next to the page, in order', async () => {
  const link = (name: string) => `<link rel="stylesheet" href="css/${name}.css">`;
  await writeFile(page('1.html'), `${link('a')}${link('b')}<p>a`);
  await writeFile(page('2.html'), `${link('b')}${link('a')}<p>a`);
  await writeFile(page('3.html'), `${link('a')}<style>p { color: green }</style>${link('b')}<p>a`);
  expect(await translateFile(page('1.html'))).toContain('color:blue">a');
  expect(await translateFile(page('2.html'))).toContain('color:red">a');
  expect(await translateFile(page('3.html'))).toContain('color:blue">a');
});

test('follows @import, next to the file or in npm packages', async () => {
  await mkdir(page('node_modules/theme/dist'), {recursive: true});
  await writeFile(page('node_modules/theme/package.json'), '{"name": "theme", "exports": {".": "./dist/theme.css"}}');
  await writeFile(page('node_modules/theme/dist/theme.css'), ':root { --color: teal }');
  await writeFile(page('css/main.css'), '@import "theme";\n@import "./b.css" layer(base);\n@import "loop.css";\np { color: var(--color) }');
  await writeFile(page('css/loop.css'), '@import "main.css";');
  await writeFile(page('import.html'), '<link rel="stylesheet" href="css/main.css"><p>a');
  expect(await translateFile(page('import.html'))).toContain('color:teal">a');
});

test('problems name the right file and line', async () => {
  await writeFile(page('bad.html'), '<link rel="stylesheet"\n  href="css/a.css">\n<p class="bad">a</p>\n<svg></svg>');
  const error = await translateFile(page('bad.html')).catch((error) => error.message);
  expect(error).toContain('css/a.css:3: "position: fixed"');
  expect(error).toContain('bad.html:4: <svg>');
});

test('fails on a missing or remote stylesheet', async () => {
  await writeFile(page('missing.html'), '\n<link rel="stylesheet" href="no.css">');
  await writeFile(page('remote.html'), '<link rel="stylesheet" href="https://a.fr/a.css">');
  expect(translateFile(page('missing.html'))).rejects.toThrow('missing.html:2: the stylesheet "no.css" does not exist');
  expect(translateFile(page('remote.html'))).rejects.toThrow('download it');
});
