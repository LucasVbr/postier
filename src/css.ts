import {compile} from 'css-select';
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
  /** Position of its @layer, one number per level. Empty outside of any layer. */
  layer: number[];
  /** Why it can't be applied, when it depends on the reader */
  ignored?: {message: string; at: At};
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

/** Reads a stylesheet from its address, relative to the file that asks for it */
export type Load = (href: string, from: string) => {source: string; css: string};

/** What the stylesheets of a page share */
export class SheetReader {
  private readonly layers = new Map<string, number>();
  private anonymous = 0;

  constructor(
    readonly problems: Problems,
    readonly load?: Load,
  ) {}

  /** Layers are ordered by their first appearance. `parent.child` is a layer inside another one. */
  layer(name: string, parent: string): string {
    const full = [parent, name || `(${this.anonymous++})`].filter(Boolean).join('.');
    const parts = full.split('.');
    parts.forEach((_, i) => {
      const path = parts.slice(0, i + 1).join('.');
      if (!this.layers.has(path)) this.layers.set(path, this.layers.size);
    });
    return full;
  }

  position(layer: string): number[] {
    return layer ? layer.split('.').map((_, i, parts) => this.layers.get(parts.slice(0, i + 1).join('.'))!) : [];
  }
}

/** Later layers win, and rules outside of any layer win over all of them */
export function compareLayers(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const [x, y] = [a[i] ?? Infinity, b[i] ?? Infinity];
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/** Pseudo-classes that depend on the reader: nothing in a sent mail can follow them */
const DYNAMIC = /:(hover|focus-visible|focus-within|focus|active|visited|target|checked|disabled|enabled|indeterminate|popover-open|modal|open|fullscreen|placeholder-shown|autofill|(?:user-)?(?:in)?valid|read-only|read-write|required|optional|in-range|out-of-range|default|playing|paused)\b/;
const PSEUDO_ELEMENT = /::?(before|after|first-letter|first-line)\b|::[a-z-]+(\([^)]*\))?/;

/** The same selector, without what depends on the reader */
const atRest = (selector: string) =>
  selector
    .replace(/:not\((?:[^()]|\([^()]*\))*\)/g, (not) => (DYNAMIC.test(not) ? '' : not))
    .replace(new RegExp(DYNAMIC, 'g'), '')
    .replace(new RegExp(PSEUDO_ELEMENT, 'g'), '')
    .replace(/([>+~\s])$/, '$1*');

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
      // Settings of the reader that no mail can follow
      else if (/^\(\s*(forced-colors\s*:\s*active|prefers-reduced-motion(\s*:\s*reduce)?|prefers-contrast\s*:.*|(any-)?hover\s*:\s*hover|(any-)?pointer\s*:.*)\s*\)$/.test(text)) test.never = true;
      else if (/^\(\s*(prefers-reduced-motion\s*:\s*no-preference|forced-colors\s*:\s*none)\s*\)$/.test(text)) continue;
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
export function readSheet(css: string, at: At, reader: SheetReader, outside: {media?: MediaTest[][]; layer?: string; from?: string[]} = {}): Sheet {
  const {problems} = reader;
  const sheet: Sheet = {rules: [], fonts: []};
  const where = (node: CssNode): At => ({source: at.source, line: node.loc?.start.line ?? at.line});

  const tree = csstree.parse(markNestedRules(css), {
    parseValue: false,
    positions: true,
    line: at.line,
    onParseError: (error: Error & {line?: number}) =>
      problems.add('error', `invalid CSS: ${error.message}`, {source: at.source, line: error.line ?? at.line}),
  });

  function addRule(node: RuleNode, media: MediaTest[][], parent: string, layer: string) {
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
        const message = PSEUDO_ELEMENT.test(text)
          ? `"${text}" is ignored: put the content in the HTML instead`
          : DYNAMIC.test(text.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '')) ? `"${text}" is ignored: a mail does not react to the reader` : undefined;
        try {
          const clean = atRest(text).replaceAll(':root', 'html').trim() || '*';
          const ast = csstree.parse(clean, {context: 'selector'}) as Selector;
          sheet.rules.push({
            matches: compile<Element, Element>(clean),
            specificity: specificity(ast),
            media,
            layer: reader.position(layer),
            declarations,
            ignored: message ? {message, at: where(node)} : undefined,
          });
        } catch {
          // What remains without the reader is not always a selector, such as `:is(:hover)`
          if (!message) problems.add('error', `"${text}" is not a selector postier can read`, where(node));
        }
      }
    }
    addAll(children.filter((child) => child.type !== 'Declaration'), media, texts.join(', '), layer);
  }

  function addAll(nodes: CssNode[], media: MediaTest[][], parent: string, layer: string) {
    for (const node of nodes) {
      if (node.type === 'Rule') addRule(node, media, parent, layer);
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
            addRule(shell, [...media, tests], '', layer);
          } else addAll(node.block?.children.toArray() ?? [], [...media, tests], '', layer);
        } else if (node.name === 'layer') {
          const names = query.split(',').map((name) => reader.layer(name.trim(), layer));
          if (node.block) addAll(node.block.children.toArray(), media, parent, names[0]!);
        } else if (node.name === 'supports') {
          // The translation does the work of a modern browser
          if (!/^\s*not\b/.test(query)) addAll(node.block?.children.toArray() ?? [], media, parent, layer);
        } else if (node.name === 'import') addImport(query, where(node), media, layer);
        else if (node.name === 'font-face') sheet.fonts.push(csstree.generate(node));
        // An animation is reported where it is used
        else if (node.name !== 'keyframes' && node.name !== 'charset') problems.add('error', `"@${node.name}" is not supported`, where(node));
      }
    }
  }

  /** `@import 'file.css' layer(name) (max-width: 480px)` */
  function addImport(query: string, from: At, media: MediaTest[][], layer: string) {
    const match = /^(?:url\(\s*)?(?:"([^"]*)"|'([^']*)'|([^\s)"']+))\s*\)?\s*(layer(?:\(([^)]*)\))?)?\s*(.*)$/.exec(query.trim());
    const href = match?.[1] ?? match?.[2] ?? match?.[3];
    if (!href) return void problems.add('error', `"@import ${query}" is not valid`, from);
    if (!reader.load) return void problems.add('error', `"@import ${query}" can't be read from here: use translateFile()`, from);

    const tests = match![6] ? readMedia(match![6]) : [];
    if (!tests) return void problems.add('error', `"@import ${query}" has a condition that is not supported`, from);
    try {
      const file = reader.load(href, from.source);
      const parents = outside.from ?? [at.source];
      if (parents.includes(file.source)) return;
      const inside = readSheet(file.css, {source: file.source, line: 1}, reader, {
        media: tests.length > 0 ? [...media, tests] : media,
        layer: match![4] ? reader.layer(match![5] ?? '', layer) : layer,
        from: [...parents, file.source],
      });
      sheet.rules.push(...inside.rules);
      sheet.fonts.push(...inside.fonts);
    } catch (error) {
      problems.add('error', (error as Error).message, from);
    }
  }

  if (tree.type === 'StyleSheet') addAll(tree.children.toArray(), outside.media ?? [], '', outside.layer ?? '');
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
  dark ||= sheets.some(({rules}) => rules.some(({declarations}) => declarations.some(({value}) => /light-dark\(/i.test(value))));
  return [
    ...[...widths].sort((a, b) => b - a).map((width) => ({query: `(max-width: ${width}px)`, screen: {width, dark: false}})),
    ...(dark ? [{query: '(prefers-color-scheme: dark)', screen: {width: desktop, dark: true}}] : []),
  ];
}
