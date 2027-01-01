import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {translatePage, type Options} from './translate.ts';

/** Translates an HTML file. Its stylesheets are read from the disk, with their `@import`. */
export async function translateFile(file: string, options: Options = {}): Promise<string> {
  const html = await readFile(file, 'utf8');
  const folder = path.dirname(path.resolve(file));

  const load = (href: string, from: string) => {
    if (/^([a-z]+:)?\/\//i.test(href)) throw new Error(`"${href}" is on the web: download it next to the page`);

    // Names are relative to the page, which makes them short in the messages
    const parent = from === file ? path.resolve(file) : path.resolve(folder, from);
    const found = findSheet(decodeURIComponent(href.split(/[?#]/)[0]!), parent);
    if (!found) throw new Error(`the stylesheet "${href}" does not exist`);
    return {source: path.relative(folder, found.file), css: found.css};
  };
  return translatePage(html, options, {page: file, load});
}

/** Next to the file that asks for it first, then in the npm packages, as bundlers do */
function findSheet(name: string, parent: string): {file: string; css: string} | undefined {
  const read = (file: string) => {
    try {
      return {file, css: readFileSync(file, 'utf8')};
    } catch {
      return undefined;
    }
  };
  const near = read(path.resolve(path.dirname(parent), name));
  if (near || /^[./]/.test(name)) return near;
  try {
    return read(createRequire(parent).resolve(name));
  } catch {
    return undefined;
  }
}
