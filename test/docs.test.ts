import {expect, test} from 'bun:test';
import {update} from '../scripts/docs.ts';

test('the examples of the documentation are up to date (bun run docs)', async () => {
  const doc = await Bun.file(new URL('../docs/traduction.md', import.meta.url)).text();
  expect(update(doc)).toBe(doc);
});
