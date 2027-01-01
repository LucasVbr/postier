import {createRequire} from 'node:module';
import {dirname, resolve} from 'node:path';

/** A stylesheet with its `@import` inside. Files are found next to the one that asks for them, then in npm packages. */
export async function readSheet(name: string, from: string): Promise<string> {
  const near = resolve(dirname(from), name);
  const file = (await Bun.file(near).exists()) ? near : createRequire(from).resolve(name);
  let css = await Bun.file(file).text();
  for (const [rule, , href] of css.matchAll(/@import\s+(['"])([^'"]+)\1\s*;/g)) {
    const inside = await readSheet(href!, file);
    css = css.replace(rule, () => inside);
  }
  return css;
}

/** A page with its stylesheets inside, since a browser does not look in npm packages */
export async function readPage(file: string): Promise<string> {
  let html = await Bun.file(file).text();
  for (const [link, href] of html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)) {
    const css = await readSheet(href!, file);
    html = html.replace(link, () => `<style>${css}</style>`);
  }
  return html;
}
