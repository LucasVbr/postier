import {expect, test} from 'bun:test';
import {translateFile} from '../src/file.ts';
import type {Problem} from '../src/problems.ts';

const FOLDER = new URL('./frameworks/', import.meta.url).pathname;

// `bun run compare` checks that they look the same. Here, nothing must be refused.
test.each([...new Bun.Glob('*.html').scanSync(FOLDER)].sort())('%s is translated', async (name) => {
  const problems: Problem[] = [];
  const mail = await translateFile(FOLDER + name, {onWarning: (problem) => problems.push(problem)});
  expect(mail).toContain('on its way');
  expect(mail).not.toMatch(/var\(|calc\(|NaN|undefined/);
  expect(problems.filter(({message}) => /impossible|not supported/.test(message))).toEqual([]);
});
