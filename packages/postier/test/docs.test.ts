import {describe, expect, test} from 'bun:test';
import {dirname, resolve} from 'node:path';
import {problems, readDocs, update} from '../scripts/docs.ts';

const docs = await readDocs();
const README = {name: 'README.md', path: new URL('../../../README.md', import.meta.url).pathname};

/** The address that GitHub gives to a title */
const slug = (title: string) => title.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
const withoutCode = (text: string) => text.replace(/```[\s\S]*?```/g, '');
const titles = (text: string) => [...withoutCode(text).matchAll(/^(#+) (.+)$/gm)].map(([, level, title]) => ({level: level!.length, title: title!}));

describe.each(docs)('docs/$name', ({path, text}) => {
  test('the examples are up to date (bun run docs)', () => expect(update(text)).toBe(text));

  test('the examples have no problem, except the ones that show some', () => {
    const blocks = [...text.matchAll(/([^\n]*)\n\n```html\n([\s\S]*?)```(?=(?:\n\n([^\n]*))?)/g)];
    expect(blocks.length).toBeGreaterThan(0);
    for (const [, before, html, after] of blocks) {
      if (/^(Devient|Becomes|Le mail complet|The whole mail) ?:$/.test(before!) || /^(Affiche|Prints) ?:$/.test(after ?? '')) continue;
      expect({html, problems: problems(html!)}).toEqual({html, problems: ''});
    }
  });

  test('the links lead somewhere', async () => {
    for (const [, file, anchor] of withoutCode(text).matchAll(/\]\((?!https?:)([^)#]*)(?:#([^)]*))?\)/g)) {
      const target = file ? resolve(dirname(path), file) : path;
      expect({target, exists: await Bun.file(target).exists()}).toEqual({target, exists: true});
      if (anchor) expect(titles(await Bun.file(target).text()).map(({title}) => slug(title))).toContain(anchor);
    }
  });
});

test.each([
  ['fr/guide.md', 'en/guide.md'],
  ['fr/traduction.md', 'en/translation.md'],
])('%s and %s have the same structure', (french, english) => {
  const shape = (name: string) => {
    const {text} = docs.find((doc) => doc.name === name)!;
    return {
      titles: titles(text).map(({level}) => level),
      blocks: [...text.matchAll(/^```(\w+)$/gm)].map(([, language]) => language),
      rows: text.match(/^\|/gm)?.length,
    };
  };
  expect(shape(english)).toEqual(shape(french));
});

test('the README links to existing files', async () => {
  const text = await Bun.file(README.path).text();
  for (const [, file] of text.matchAll(/\]\((?!https?:)([^)#]+)\)/g)) expect(await Bun.file(resolve(dirname(README.path), file!)).exists()).toBe(true);
});
