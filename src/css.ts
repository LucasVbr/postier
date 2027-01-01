import {is} from 'css-select';
import * as csstree from 'css-tree';
import type {CssNode, Rule as RuleNode, Selector, SelectorList} from 'css-tree';
import type {Element} from 'domhandler';
import type {At, Problems} from './problems.ts';
import {split, toPixels} from './values.ts';

export type Declaration = {property: string; value: string; important: boolean; at: At};

/** One way to satisfy a media query. Widths are in pixels. */
type MediaTest = {min: number; max: number; dark?: boolean; never?: boolean};

export type Rule = {
  matches: (element: Element) => boolean;
  /** ids, classes and tags packed in one number: the highest wins */
  specificity: number;
  /** One entry per surrounding @media: all must pass, each through any of its tests */
  media: MediaTest[][];
  declarations: Declaration[];
};

export type Sheet = {rules: Rule[]; fonts: string[]};

/** The screen a stylesheet is read for */
export type Screen = {width: number; dark: boolean};

export const applies = (rule: Rule, screen: Screen) =>
  rule.media.every((tests) =>
    tests.some(
      (test) => !test.never && screen.width >= test.min && screen.width <= test.max && (test.dark ?? screen.dark) === screen.dark,
    ),
  );

/** Pseudo-classes that depend on the reader: nothing in a sent mail can follow them */
const DYNAMIC = /:(hover|focus|focus-visible|focus-within|active|visited|target|checked|disabled|enabled)\b/;

function specificity(selector: CssNode): number {
  let total = 0;
  if (selector.type !== 'Selector') return 0;

  selector.children.forEach((node) => {
    if (node.type === 'IdSelector') total += 1_000_000;
    else if (node.type === 'ClassSelector' || node.type === 'AttributeSelector') total += 1_000;
    else if (node.type === 'TypeSelector') total += node.name === '*' ? 0 : 1;
    else if (node.type === 'PseudoClassSelector') {
      if (node.name === 'where') return;
      if (node.name === 'is' || node.name === 'not' || node.name === 'has') {
        const list = node.children?.first;
        if (list?.type === 'SelectorList') total += Math.max(...list.children.toArray().map(specificity));
      } else total += 1_000;
    }
  });
  return total;
}

function readMedia(query: string): MediaTest[] | undefined {
  const units = {em: 16, rem: 16, percent: 0};
  const tests: MediaTest[] = [];

  for (const alternative of split(query, ',')) {
    const test: MediaTest = {min: 0, max: Infinity};
    for (const part of alternative.toLowerCase().split(/\s+and\s+/)) {
      const text = part.trim();
      const size = /^\(\s*(min|max)-width\s*:\s*([^)]+)\)$/.exec(text);
      const range = /^\(\s*width\s*(<=?|>=?)\s*([^)]+)\)$/.exec(text);
      const scheme = /^\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)$/.exec(text);

      if (/^(only\s+)?(screen|all)$/.test(text)) continue;
      if (/^(only\s+)?print$/.test(text)) test.never = true;
      else if (scheme) test.dark = scheme[1] === 'dark';
      else if (size || range) {
        const pixels = toPixels((size ?? range)![2]!, units);
        if (pixels === undefined) return undefined;
        const sign = size ? (size[1] === 'min' ? '>=' : '<=') : range![1]!;
        if (sign === '>=') test.min = Math.max(test.min, pixels);
        else if (sign === '>') test.min = Math.max(test.min, pixels + 1);
        else if (sign === '<=') test.max = Math.min(test.max, pixels);
        else test.max = Math.min(test.max, pixels - 1);
      } else return undefined;
    }
    tests.push(test);
  }
  return tests;
}

/** Reads `style="..."` */
export function readDeclarations(css: string, at: At, problems: Problems): Declaration[] {
  const list = csstree.parse(css, {
    context: 'declarationList',
    parseValue: false,
    positions: true,
    line: at.line,
    onParseError: (error) => problems.add('error', `invalid CSS: ${error.message}`, at),
  });
  return list.type === 'DeclarationList' ? list.children.toArray().flatMap((node) => toDeclaration(node, at.source)) : [];
}

function toDeclaration(node: CssNode, source: string): Declaration[] {
  if (node.type !== 'Declaration') return [];
  const custom = node.property.startsWith('--');
  return [
    {
      property: custom ? node.property : node.property.toLowerCase(),
      value: csstree.generate(node.value).trim(),
      important: Boolean(node.important),
      at: {source, line: node.loc?.start.line ?? 0},
    },
  ];
}

/**
 * css-tree only reads a nested rule when it starts with a symbol: `.card { p { } }` needs to be `.card { & p { } }`.
 * Both mean the same thing. Nothing moves to another line.
 */
function markNestedRules(css: string): string {
  const blocks: ('rule' | 'at-rule')[] = [];
  let result = '';
  let start = 0; // Where the current selector or declaration starts, in `result`

  for (const [token] of css.matchAll(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|[{};]|[^{};"'/]+|[\s\S]/g)) {
    if (token === '{') {
      const before = result.slice(start);
      const text = before.replace(/\/\*[\s\S]*?\*\//g, '').trim();
      if (blocks.includes('rule') && text && !/^[@&]/.test(text)) {
        const at = start + before.lastIndexOf(text);
        if (at >= start) result = `${result.slice(0, at)}& ${result.slice(at)}`;
      }
      blocks.push(text.startsWith('@') ? 'at-rule' : 'rule');
    } else if (token === '}') blocks.pop();
    result += token;
    if (/^[{};]$/.test(token)) start = result.length;
  }
  return result;
}

/** Reads a stylesheet. `at` is where it starts, for the line numbers. */
export function readSheet(css: string, at: At, problems: Problems): Sheet {
  const sheet: Sheet = {rules: [], fonts: []};
  const where = (node: CssNode): At => ({source: at.source, line: node.loc?.start.line ?? at.line});

  const tree = csstree.parse(markNestedRules(css), {
    parseValue: false,
    positions: true,
    line: at.line,
    onParseError: (error: Error & {line?: number}) =>
      problems.add('error', `invalid CSS: ${error.message}`, {source: at.source, line: error.line ?? at.line}),
  });

  function addRule(node: RuleNode, media: MediaTest[][], parent: string) {
    if (node.prelude.type !== 'SelectorList') return;

    // Nested rules become flat ones: `.card { a { } }` is `:is(.card) a { }`
    const texts = (node.prelude as SelectorList).children.toArray().map((selector) => {
      const text = csstree.generate(selector);
      if (!parent) return text;
      return text.includes('&') ? text.replaceAll('&', `:is(${parent})`) : `:is(${parent}) ${text}`;
    });
    const children = node.block.children.toArray();
    const declarations = children.flatMap((child) => toDeclaration(child, at.source));

    if (declarations.length > 0) {
      for (const text of texts) {
        if (DYNAMIC.test(text)) {
          problems.add('warning', `"${text}" is ignored: a mail does not react to the reader`, where(node));
          continue;
        }
        if (/::|:(before|after)\b/.test(text)) {
          problems.add('warning', `"${text}" is ignored: put the content in the HTML instead`, where(node));
          continue;
        }
        try {
          const ast = csstree.parse(text, {context: 'selector'}) as Selector;
          const clean = text.replaceAll(':root', 'html');
          sheet.rules.push({
            matches: (element) => is(element, clean),
            specificity: specificity(ast),
            media,
            declarations,
          });
        } catch {
          problems.add('error', `"${text}" is not a selector postier can read`, where(node));
        }
      }
    }
    addAll(children.filter((child) => child.type !== 'Declaration'), media, texts.join(', '));
  }

  function addAll(nodes: CssNode[], media: MediaTest[][], parent = '') {
    for (const node of nodes) {
      if (node.type === 'Rule') addRule(node, media, parent);
      else if (node.type === 'Atrule') {
        const query = node.prelude ? csstree.generate(node.prelude) : '';
        if (node.name === 'media') {
          const tests = readMedia(query);
          if (!tests) problems.add('error', `"@media ${query}" is not supported: use width or prefers-color-scheme`, where(node));
          else if (parent) {
            const nested = node.block?.children.toArray() ?? [];
            const rule = csstree.parse(`${parent} {}`, {positions: true, line: where(node).line}) as csstree.StyleSheet;
            const shell = rule.children.first as RuleNode;
            shell.block.children.fromArray(nested);
            addRule(shell, [...media, tests], '');
          } else addAll(node.block?.children.toArray() ?? [], [...media, tests]);
        } else if (node.name === 'font-face') sheet.fonts.push(csstree.generate(node));
        else if (node.name === 'keyframes' || node.name === 'charset') {
          if (node.name === 'keyframes') problems.add('warning', '"@keyframes" is ignored: animations do not work in most mails', where(node));
        } else problems.add('error', `"@${node.name}" is not supported`, where(node));
      }
    }
  }

  if (tree.type === 'StyleSheet') addAll(tree.children.toArray(), []);
  return sheet;
}

/** The screen sizes where the page changes, and the dark mode */
export function findScreens(sheets: Sheet[], desktop: number): {query: string; screen: Screen}[] {
  const widths = new Set<number>();
  let dark = false;

  for (const test of sheets.flatMap((sheet) => sheet.rules.flatMap((rule) => rule.media.flat()))) {
    if (test.max < desktop) widths.add(test.max);
    if (test.min > 0 && test.min <= desktop) widths.add(test.min - 1);
    dark ||= test.dark === true;
  }
  return [
    ...[...widths].sort((a, b) => b - a).map((width) => ({query: `(max-width: ${width}px)`, screen: {width, dark: false}})),
    ...(dark ? [{query: '(prefers-color-scheme: dark)', screen: {width: desktop, dark: true}}] : []),
  ];
}
