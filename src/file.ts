import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {translatePage, type Options} from './translate.ts';

const LINK = /<link\b[^>]*>/gi;
const attribute = (tag: string, name: string) => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)?.slice(1).find(Boolean);

/**
 * Translates an HTML file. Its `<link rel="stylesheet">` are read from the disk, next to the file.
 * Each one keeps its place among the <style> tags, so that the order of the cascade does not change.
 */
export async function translateFile(file: string, options: Options = {}): Promise<string> {
  const html = await readFile(file, 'utf8');
  const sheets = new Map<string, string>();
  let result = '';
  let position = 0;

  for (const match of html.matchAll(LINK)) {
    const [tag] = match;
    const href = attribute(tag, 'href');
    if (!href || !/\bstylesheet\b/i.test(attribute(tag, 'rel') ?? '')) continue;

    const line = html.slice(0, match.index).split('\n').length;
    if (/^([a-z]+:)?\/\//i.test(href)) {
      throw new Error(`${file}:${line}: "${href}" is on the web: download it next to the page`);
    }
    const css = await readFile(path.resolve(path.dirname(file), decodeURIComponent(href.split(/[?#]/)[0]!)), 'utf8').catch(() => {
      throw new Error(`${file}:${line}: the stylesheet "${href}" does not exist`);
    });
    const media = attribute(tag, 'media');
    sheets.set(href, media ? `@media ${media} {${css}}` : css);
    // Same number of lines as the link, to keep the line numbers of the page
    result += `${html.slice(position, match.index)}<style data-postier-file="${href}"></style>${'\n'.repeat(tag.split('\n').length - 1)}`;
    position = match.index + tag.length;
  }
  return translatePage(result + html.slice(position), options, {page: file, sheets});
}
