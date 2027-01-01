import {adapter} from 'parse5-htmlparser2-tree-adapter';
import {parse} from 'parse5';
import type {Document, Element} from 'domhandler';
import {findScreens, readSheet, SheetReader, type Load, type Sheet} from './css.ts';
import {BROWSER_CSS} from './defaults.ts';
import {generatePage} from './generate.ts';
import {Responsive} from './mail.ts';
import {PostierError, Problems, type At, type Problem} from './problems.ts';
import {color} from './rules/box.ts';
import {vary, type Context} from './rules/context.ts';
import {layoutBlock} from './rules/flow.ts';
import {escape} from './rules/html.ts';
import {inlineHtml} from './rules/text.ts';
import {computeStyles} from './style.ts';
import {readWeb, type WebBox} from './web.ts';

export type Options = {
  /** A stylesheet, read before the <style> tags of the page */
  css?: string;
  /** Width of the mail in pixels. 600 by default: it fits in every client. */
  width?: number;
  /** Called for each detail that will be lost. The layout stays right. */
  onWarning?: (problem: Problem) => void;
};

/** Large screens, where the mail has its full width */
const DESKTOP = 1024;
/** Gmail hides the end of bigger mails */
const GMAIL_LIMIT = 102_000;

/** For a page that comes from the disk: its name, and how to read its stylesheets */
export type Files = {page: string; load: Load};

export function translatePage(html: string, {css, width = 600, onWarning}: Options, files?: Files): string {
  const source = files?.page ?? 'html';
  const problems = new Problems();
  const document = parse(html, {treeAdapter: adapter, sourceCodeLocationInfo: true}) as Document;
  const root = document.children.find((node): node is Element => node.type === 'tag')!;
  const locate = (element: Element): At => ({
    source,
    line: element.sourceCodeLocation?.startLine ?? element.children.find((child) => child.sourceCodeLocation)?.sourceCodeLocation?.startLine ?? 1,
  });
  const find = (names: string[], from: Element = root): Element[] =>
    from.children.flatMap((child) => ('attribs' in child ? [...(names.includes(child.name) ? [child] : []), ...find(names, child)] : []));

  // 1. CSS: every source goes through the same cascade
  const sheets: Sheet[] = [];
  const reader = new SheetReader(problems, files?.load);
  if (css) sheets.push(readSheet(css, {source: 'css', line: 1}, reader));

  for (const element of find(['style', 'link'])) {
    const {href = '', rel = '', media} = element.attribs;
    const wrap = (text: string) => (media ? `@media ${media} {${text}}` : text);
    const text = element.children[0];

    if (element.name === 'style' && text?.type === 'text') {
      sheets.push(readSheet(wrap(text.data), {source, line: text.sourceCodeLocation?.startLine ?? locate(element).line}, reader));
    } else if (element.name === 'link' && /\bstylesheet\b/i.test(rel)) {
      if (!files) {
        problems.add('error', `"${href}" can't be read from here: use translateFile(), or the css option`, locate(element));
        continue;
      }
      try {
        const file = files.load(href, source);
        sheets.push(readSheet(wrap(file.css), {source: file.source, line: 1}, reader));
      } catch (error) {
        problems.add('error', (error as Error).message, locate(element));
      }
    }
  }

  // 2. Web model: a style for each element, on each screen of the page
  const browser = readSheet(BROWSER_CSS, {source: 'browser', line: 1}, new SheetReader(new Problems()));
  const variants = findScreens(sheets, DESKTOP);
  const styles = [{width: DESKTOP, dark: false}, ...variants.map(({screen}) => screen)].map((screen) =>
    computeStyles(root, browser, sheets, screen, locate, problems, true, reader.properties),
  );
  const body = find(['body'])[0]!;
  const page = readWeb(body, styles, locate, problems);

  // 3. Rules: from the web model to the mail model
  const responsive = new Responsive();
  const window = styles[0]!.get(root)!;
  const behind = [page.style, window].map((style) => color(style, 'background-color', '#ffffff')).find((value) => value !== 'transparent');
  const context: Context = {
    width, mail: width, behind: behind ?? '#ffffff', queries: variants.map(({query}) => query), responsive, problems,
  };
  const preview = takePreview(page, context);
  const bodyClass = vary(page, context, (style) => ({'background-color': color(style, 'background-color', '#ffffff')}));
  const {blocks} = layoutBlock(page, context, {item: true, page: true});

  const errors = problems.list.filter(({level}) => level === 'error');
  if (errors.length > 0) throw new PostierError(errors);

  // 4. Generator: from the mail model to text
  const title = find(['title'])[0]?.children[0];
  const result = generatePage({
    lang: root.attribs.lang,
    dir: root.attribs.dir,
    title: title?.type === 'text' ? escape(title.data.trim()) : '',
    width,
    background: behind,
    bodyClass,
    preview,
    fonts: sheets.flatMap((sheet) => sheet.fonts),
    media: responsive.toString(),
    blocks,
  });

  if (new TextEncoder().encode(result).length > GMAIL_LIMIT) {
    problems.add('warning', 'the mail is over 102 KB: Gmail will hide the end', {source, line: 1});
  }
  for (const problem of problems.list) if (problem.level === 'warning') onWarning?.(problem);
  return result;
}

/** A hidden first element is the text that inboxes show after the subject */
function takePreview(page: WebBox, context: Context): string {
  const first = page.children.find((child) => child.kind === 'box');
  if (first?.kind !== 'box' || first.style.get('display') !== 'none' || first.children.length === 0) return '';
  page.children = page.children.filter((child) => child !== first);
  return inlineHtml(first.children, first.style, context).replace(/<[^>]*>/g, '').trim();
}
