import type {Element} from 'domhandler';
import {applies, compareLayers, readDeclarations, type Declaration, type Rule, type Screen, type Sheet} from './css.ts';
import {COPIED, INHERITED, SILENT, SUPPORTED} from './defaults.ts';
import type {At, Problems} from './problems.ts';
import {call, split, toPixels} from './values.ts';

const SIDES = ['top', 'right', 'bottom', 'left'] as const;
export type Side = (typeof SIDES)[number];

const INITIAL: Record<string, string> = {
  display: 'inline',
  'color-scheme': 'normal',
  color: '#000000',
  'font-family': 'Times, serif',
  'font-weight': 'normal',
  'font-style': 'normal',
  'line-height': 'normal',
  'letter-spacing': 'normal',
  'text-align': 'start',
  'text-transform': 'none',
  'text-decoration': 'none',
  'text-shadow': 'none',
  'white-space': 'normal',
  'list-style-type': 'disc',
  'flex-direction': 'row',
  'flex-wrap': 'nowrap',
  'flex-grow': '0',
  'flex-shrink': '1',
  'flex-basis': 'auto',
  order: '0',
  'align-items': 'normal',
  'align-self': 'auto',
  'justify-content': 'normal',
  'justify-items': 'normal',
  'justify-self': 'auto',
  'row-gap': '0',
  'column-gap': '0',
  'grid-template-columns': 'none',
  'grid-column-start': 'auto',
  'grid-column-end': 'auto',
  'background-color': 'transparent',
  'background-image': 'none',
  'box-sizing': 'content-box',
  'vertical-align': 'baseline',
};

type Value = {value: string; at: At};

/** The final style of one element, whatever the place its CSS was written */
export class Style {
  constructor(
    private readonly values: Map<string, Value>,
    readonly variables: Map<string, string>,
    readonly fontSize: number,
    private readonly rootSize: number,
    private readonly problems: Problems,
  ) {}

  has(property: string) {
    return this.values.has(property);
  }

  get(property: string): string {
    return this.values.get(property)?.value ?? INITIAL[property] ?? (/^(margin|padding)-/.test(property) ? '0' : /^border-.*-color$/.test(property) ? 'currentcolor' : /^border-.*-style$/.test(property) ? 'none' : 'auto');
  }

  at(property: string): At {
    return this.values.get(property)?.at ?? {source: 'html', line: 1};
  }

  /** A length in pixels. `auto`, `none` and the like give undefined. */
  length(property: string, percent = 0): number | undefined {
    const value = this.get(property);
    if (/^(auto|none|normal|content|(fit|min|max)-content|stretch)$/.test(value)) return undefined;
    // A percentage of a height that nobody gave is the same as `auto`
    if (/^(min-)?height$/.test(property) && /^[.\d]+%$/.test(value)) return undefined;
    const pixels = toPixels(value, {em: this.fontSize, rem: this.rootSize, percent});
    if (pixels === undefined) this.problems.add('error', `"${property}: ${value}" cannot be converted to pixels`, this.at(property));
    return pixels;
  }

  px = (property: string, percent = 0) => this.length(property, percent) ?? 0;

  report(level: 'error' | 'warning', message: string, property: string) {
    this.problems.add(level, message, this.at(property));
  }

  get units() {
    return {em: this.fontSize, rem: this.rootSize, percent: 0};
  }

  entries() {
    return [...this.values].map(([property, {value}]) => [property, value] as const);
  }

  /** The same style, with other values */
  with(changes: Record<string, string>) {
    const values = new Map(this.values);
    for (const [property, value] of Object.entries(changes)) values.set(property, {value, at: this.at(property)});
    return new Style(values, this.variables, this.fontSize, this.rootSize, this.problems);
  }

  /** The style of a box that CSS creates by itself around loose text */
  anonymous() {
    const values = new Map([...this.values].filter(([property]) => INHERITED.has(property)));
    values.set('display', {value: 'block', at: this.at('display')});
    return new Style(values, this.variables, this.fontSize, this.rootSize, this.problems);
  }
}

const boxSides = (value: string) => {
  const [top = '0', right = top, bottom = top, left = right] = split(value);
  return [top, right, bottom, left];
};

const LINE_STYLES = /^(none|hidden|solid|dashed|dotted|double|groove|ridge|inset|outset)$/;
const isLength = (value: string) => /^[+-]?[.\d]|^(calc|min|max|clamp)\(/i.test(value);

/** Writes a shorthand as the properties it stands for */
function expand(property: string, value: string): [string, string][] {
  if (/^border-(inline|block)(-start|-end)/.test(property)) {
    const physical = property.replace('inline-start', 'left').replace('inline-end', 'right').replace('block-start', 'top').replace('block-end', 'bottom');
    return expand(physical, value);
  }
  if (/^border-(inline|block)/.test(property)) {
    const sides = property.startsWith('border-inline') ? ['left', 'right'] : ['top', 'bottom'];
    return sides.flatMap((side) => expand(property.replace(/inline|block/, side), value));
  }
  const corner = /^border-(start|end)-(start|end)-radius$/.exec(property);
  if (corner) return [[`border-${corner[1] === 'start' ? 'top' : 'bottom'}-${corner[2] === 'start' ? 'left' : 'right'}-radius`, value]];
  const parts = split(value);
  const [first = '', second] = parts;
  const both = (names: [string, string]): [string, string][] => [
    [names[0], first],
    [names[1], second ?? first],
  ];

  if (/^(inherit|initial|unset|revert)$/.test(value)) {
    const part = /^border-(width|style|color)$/.exec(property)?.[1];
    const names = part ? SIDES.map((side) => `border-${side}-${part}`)
      : property === 'flex' ? ['flex-grow', 'flex-shrink', 'flex-basis']
      : property === 'gap' ? ['row-gap', 'column-gap']
      : SUPPORTED.has(property) ? []
      : [...SUPPORTED].filter((name) => name.startsWith(`${property}-`) && !/^border-(collapse|spacing)$/.test(name));
    if (property === 'font') names.push('line-height');
    return names.length > 0 ? names.map((name) => [name, value]) : [[property, value]];
  }

  switch (property) {
    case 'margin':
    case 'padding':
      return boxSides(value).map((size, i) => [`${property}-${SIDES[i]}`, size]);
    case 'margin-inline':
    case 'padding-inline':
      return both([property.replace('inline', 'left'), property.replace('inline', 'right')]);
    case 'margin-block':
    case 'padding-block':
      return both([property.replace('block', 'top'), property.replace('block', 'bottom')]);
    case 'margin-inline-start':
    case 'padding-inline-start':
      return [[property.replace('inline-start', 'left'), value]];
    case 'margin-inline-end':
    case 'padding-inline-end':
      return [[property.replace('inline-end', 'right'), value]];
    case 'margin-block-start':
    case 'padding-block-start':
      return [[property.replace('block-start', 'top'), value]];
    case 'margin-block-end':
    case 'padding-block-end':
      return [[property.replace('block-end', 'bottom'), value]];
    case 'inline-size':
      return [['width', value]];
    case 'max-inline-size':
      return [['max-width', value]];
    case 'border-width':
    case 'border-style':
    case 'border-color':
      return boxSides(value).map((part, i) => [property.replace('border', `border-${SIDES[i]}`), part]);
    case 'border':
    case 'border-top':
    case 'border-right':
    case 'border-bottom':
    case 'border-left': {
      const style = parts.find((part) => LINE_STYLES.test(part)) ?? 'none';
      const width = parts.find((part) => isLength(part) || /^(thin|medium|thick)$/.test(part)) ?? 'medium';
      const color = parts.find((part) => part !== style && part !== width) ?? 'currentcolor';
      const sides = property === 'border' ? SIDES.map((side) => `border-${side}`) : [property];
      return sides.flatMap((side): [string, string][] => [
        [`${side}-style`, style],
        [`${side}-width`, {thin: '1px', medium: '3px', thick: '5px'}[width] ?? width],
        [`${side}-color`, color],
      ]);
    }
    case 'background': {
      const image = parts.find((part) => /^(url|(repeating-)?(linear|radial|conic)-gradient)\(/i.test(part)) ?? 'none';
      const color = parts.find((part) => /^#|^(rgb|hsl|ok|color|lab|lch|hwb)[a-z-]*\(|^(transparent|currentcolor)$/i.test(part)) ??
        parts.find((part) => /^[a-z]+$/i.test(part) && !/^(none|center|top|bottom|left|right|cover|contain|fixed|local|scroll|no-repeat|repeat|round|space)$/i.test(part));
      return [
        ['background-color', color ?? 'transparent'],
        ['background-image', image],
        ['background-size', /\/\s*(cover|contain)/.exec(value)?.[1] ?? 'auto'],
        ['background-position', /\b(center|top|bottom|left|right)\b/.exec(value.replace(/\(.*\)/, ''))?.[0] ?? '0 0'],
        ['background-repeat', /\bno-repeat\b/.test(value) ? 'no-repeat' : 'repeat'],
      ];
    }
    case 'font': {
      const size = parts.findIndex((part) => isLength(part) || /^(x{1,2}-small|small|medium|large|x{1,3}-large|larger|smaller)(\/|$)/.test(part));
      if (size < 0) return [];
      const [fontSize = '', lineHeight = 'normal'] = split(parts.slice(size).join(' ').replace(/\s*\/\s*/, '/').split(' ')[0]!, '/');
      const before = parts.slice(0, size);
      return [
        ['font-style', before.find((part) => /^(italic|oblique)$/.test(part)) ?? 'normal'],
        ['font-weight', before.find((part) => /^(bold|bolder|lighter|\d+)$/.test(part)) ?? 'normal'],
        ['font-size', fontSize],
        ['line-height', lineHeight],
        ['font-family', parts.slice(size).join(' ').replace(/\s*\/\s*/, '/').split(' ').slice(1).join(' ')],
      ];
    }
    case 'gap':
    case 'grid-gap':
      return both(['row-gap', 'column-gap']);
    case 'grid-row-gap':
      return [['row-gap', value]];
    case 'grid-column-gap':
      return [['column-gap', value]];
    case 'place-items':
      return both(['align-items', 'justify-items']);
    case 'place-self':
      return both(['align-self', 'justify-self']);
    case 'place-content':
      return [['justify-content', second ?? first]];
    case 'flex-flow':
      return parts.map((part) => [/wrap/.test(part) ? 'flex-wrap' : 'flex-direction', part]);
    case 'flex': {
      if (value === 'none') return [['flex-grow', '0'], ['flex-shrink', '0'], ['flex-basis', 'auto']];
      if (value === 'auto') return [['flex-grow', '1'], ['flex-shrink', '1'], ['flex-basis', 'auto']];
      const numbers = parts.filter((part) => /^[.\d]+$/.test(part));
      const basis = parts.find((part) => !numbers.includes(part));
      return [
        ['flex-grow', numbers[0] ?? '1'],
        ['flex-shrink', numbers[1] ?? '1'],
        ['flex-basis', basis ?? '0px'],
      ];
    }
    case 'grid-column': {
      const [start = 'auto', end] = split(value, '/');
      return [['grid-column-start', start], ['grid-column-end', end ?? 'auto']];
    }
    case 'list-style': {
      const type = parts.find((part) => !/^(inside|outside|url\(.*)$/.test(part));
      return [['list-style-type', type ?? 'disc']];
    }
    case 'text-decoration-line':
      return [['text-decoration', value]];
    case 'word-wrap':
      return [['overflow-wrap', value]];
    case 'overflow-x':
    case 'overflow-y':
      return [['overflow', value]];
    default:
      return [[property, value]];
  }
}

/** Says why a declaration can't be translated, if that is the case */
function check(property: string, value: string): [level: 'error' | 'warning', message: string] | undefined {
  const text = `"${property}: ${value}"`;
  if (property === 'position') {
    return value === 'static' || value === 'relative' ? undefined : ['error', `${text} is impossible in a mail: use flex or grid`];
  }
  if (/^(top|right|bottom|left|inset.*)$/.test(property)) return ['error', `${text} is impossible in a mail: use margin or padding`];
  if (property === 'float') return value === 'none' ? undefined : ['error', `${text} is not supported: use flex`];
  if (/^(transform|translate|rotate|scale)$/.test(property)) return value === 'none' ? undefined : ['error', `${text} is impossible in a mail`];
  if (/^(columns|column-count|column-width)$/.test(property)) return ['error', `${text} is not supported: use flex or grid`];
  if (/^grid-(area|template|template-areas|row|row-start|row-end)$/.test(property) || property === 'grid') {
    return value === 'auto' || value === 'none' ? undefined : ['error', `${text} is not supported: place items with grid-column`];
  }
  if (property === 'display' && !/^(none|block|inline|inline-block|flow-root|list-item|flex|inline-flex|grid|inline-grid|table.*)$/.test(value)) {
    return ['error', `${text} is not supported`];
  }
  if (/^grid-auto-flow$/.test(property) && !/^(row|column)$/.test(value)) return ['error', `${text} is not supported`];
  if (/^grid-(template|auto)-rows$/.test(property) && !/^(auto|none|min-content|max-content|1fr)$/.test(value)) {
    return ['warning', `${text} is ignored: rows follow their content`];
  }
  if (property === 'direction' && value === 'rtl') return ['error', `${text} is not supported yet: Postier only writes from left to right`];
  if (/^(z-index|visibility)$/.test(property)) return ['warning', `${text} is ignored`];
  if (SUPPORTED.has(property) || COPIED.has(property) || /^border-.*radius$/.test(property) || SILENT.test(property)) return undefined;
  if (/^(none|normal|auto|0)$/.test(value)) return undefined;
  return ['warning', `${text} is ignored: it has no equivalent in a mail`];
}

const FONT_SIZES: Record<string, number> = {
  'xx-small': 9, 'x-small': 10, small: 13, medium: 16, large: 18, 'x-large': 24, 'xx-large': 32, 'xxx-large': 48,
};

/** Replaces every var() by its value */
function replaceVariables(value: string, variables: Map<string, string>, seen: string[] = []): string | undefined {
  const start = value.search(/var\(/i);
  if (start < 0) return value;

  let end = start + 4;
  for (let depth = 1; depth > 0 && end < value.length; end++) {
    if (value[end] === '(') depth++;
    if (value[end] === ')') depth--;
  }
  const inside = value.slice(start + 4, end - 1);
  const comma = inside.indexOf(',');
  const name = (comma < 0 ? inside : inside.slice(0, comma)).trim();
  // `var(--x,)` is a variable with an empty fallback
  const found = seen.includes(name) ? undefined : (variables.get(name) ?? (comma < 0 ? undefined : inside.slice(comma + 1).trim()));
  const result = found === undefined ? undefined : replaceVariables(found, variables, [...seen, name]);
  return result === undefined ? undefined : replaceVariables(value.slice(0, start) + result + value.slice(end), variables, seen);
}

/** Keeps the right side of each light-dark(), following `color-scheme` */
function pickColors(value: string, scheme: string, dark: boolean): string {
  const start = value.search(/light-dark\(/i);
  if (start < 0) return value;

  let end = start + 11;
  for (let depth = 1; depth > 0 && end < value.length; end++) {
    if (value[end] === '(') depth++;
    if (value[end] === ')') depth--;
  }
  const [light = '', night = light] = split(value.slice(start + 11, end - 1), ',');
  const isDark = /\bdark\b/.test(scheme) && (dark || !/\blight\b/.test(scheme));
  return pickColors(value.slice(0, start) + (isDark ? night : light) + value.slice(end), scheme, dark);
}

const isElement = (node: {type: string}): node is Element => node.type === 'tag' || node.type === 'style' || node.type === 'script';

type Registered = Map<string, {inherits: boolean; initial?: string}>;

/** Computes the style of every element, for one screen */
export function computeStyles(
  root: Element,
  browser: Sheet,
  sheets: Sheet[],
  screen: Screen,
  locate: (element: Element) => At,
  problems: Problems,
  report: boolean,
  registered: Registered = new Map(),
): Map<Element, Style> {
  const styles = new Map<Element, Style>();
  const inline = new Map<Element, Declaration[]>();
  const order = (origin: number, declaration: Declaration) => origin + (declaration.important ? 10 : 0);

  /** `isSet`: a parent has a font size in pixels, and not only the default one or a part of it */
  function compute(element: Element, parent?: Style, isSet = false) {
    // The cascade: origin and importance first, then specificity, then the order
    const found: {weight: number; layer: number[]; specificity: number; declaration: Declaration}[] = [];
    const collect = (rules: Rule[], origin: number) => {
      for (const rule of rules) {
        if (!applies(rule, screen) || !rule.matches(element)) continue;
        if (rule.ignored) {
          if (report) problems.add(rule.ignored.level, rule.ignored.message, rule.ignored.at);
          continue;
        }
        for (const declaration of rule.declarations) {
          found.push({weight: order(origin, declaration), layer: rule.layer, specificity: rule.specificity, declaration});
        }
      }
    };
    collect(browser.rules, 0);
    collect(readAttributes(element, locate(element)), 0.5);
    for (const sheet of sheets) collect(sheet.rules, 1);

    const own = element.attribs.style;
    if (own) {
      if (!inline.has(element)) inline.set(element, readDeclarations(own, locate(element), report ? problems : new (problems.constructor as new () => Problems)()));
      for (const declaration of inline.get(element)!) found.push({weight: order(2, declaration), layer: [], specificity: 0, declaration});
    }
    found.sort((a, b) => {
      // With !important, the order of the layers is reversed
      const layers = compareLayers(a.layer, b.layer) * (a.declaration.important ? -1 : 1);
      return a.weight - b.weight || layers || a.specificity - b.specificity;
    });

    const variables = new Map(parent?.variables);
    for (const [name, {inherits, initial}] of registered) {
      if (inherits && variables.has(name)) continue;
      if (initial === undefined) variables.delete(name);
      else variables.set(name, initial);
    }
    const local = new Set<string>();
    for (const {declaration: {property, value}} of found) {
      if (!property.startsWith('--')) continue;
      if (/^(initial|unset|revert)$/.test(value)) {
        const before = value === 'initial' ? undefined : parent?.variables.get(property);
        if (before === undefined) variables.delete(property);
        else variables.set(property, before);
        local.delete(property);
      } else if (value !== 'inherit') {
        variables.set(property, value);
        local.add(property);
      }
    }
    // Children receive the result: `--a: var(--b)` keeps the `--b` of the element that declares it
    const declared = new Map(variables);
    for (const name of local) {
      const value = replaceVariables(declared.get(name)!, declared, [name]);
      if (value === undefined) variables.delete(name);
      else variables.set(name, value);
    }

    const schemes = found.filter(({declaration}) => declaration.property === 'color-scheme');
    const scheme = schemes.at(-1)?.declaration.value ?? parent?.get('color-scheme') ?? 'normal';

    const values = new Map<string, Value>();
    if (parent) {
      for (const [property] of parent.entries()) {
        if (INHERITED.has(property)) values.set(property, {value: parent.get(property), at: parent.at(property)});
      }
    }
    const inherited = new Map(values);
    const unset = (property: string) => {
      if (inherited.has(property)) values.set(property, inherited.get(property)!);
      else values.delete(property);
    };

    const touched = new Set<string>();
    for (const {declaration} of found) {
      const {property: name, at} = declaration;
      if (name.startsWith('--')) continue;
      const replaced = replaceVariables(declaration.value, variables);
      if (!replaced) {
        // As in a browser: the property goes back to its starting value. An empty variable does it on purpose.
        if (report && replaced === undefined) problems.add('warning', `"${name}: ${declaration.value}" is ignored: it uses a variable that does not exist`, at);
        for (const [property] of expand(name, 'unset')) unset(property);
        continue;
      }
      // Browsers skip the values they don't know, such as `display: -ms-flexbox`
      if (/^-(webkit|moz|ms|o)-/.test(replaced) && !name.startsWith('-')) continue;

      const value = pickColors(replaced, scheme, screen.dark);
      for (const [property, text] of expand(name, value)) {
        touched.add(property);
        if (text === 'inherit') values.set(property, {value: parent?.get(property) ?? INITIAL[property] ?? 'auto', at});
        else if (text === 'initial') values.delete(property);
        else if (text === 'unset' || text === 'revert') unset(property);
        // Browsers only center a <th> when nothing around it says something else
        else if (text === 'center-by-default') values.set(property, {value: parent?.get(property) === 'start' ? 'center' : parent!.get(property), at});
        else if (property === 'color') values.set(property, {value: text.replace(/currentcolor/gi, parent?.get('color') ?? INITIAL.color!), at});
        else values.set(property, {value: text, at});
      }
    }
    // Only what remains at the end counts
    if (report) {
      for (const property of touched) {
        const found = values.get(property);
        const problem = found && found !== inherited.get(property) ? check(property, found.value) : undefined;
        if (problem) problems.add(problem[0], problem[1], found!.at);
      }
    }

    // em and % in a font size refer to the parent
    const parentSize = parent?.fontSize ?? 16;
    const rootSize = element === root ? 16 : styles.get(root)!.fontSize;
    const size = values.get('font-size');
    let fontSize = parentSize;
    if (size && size !== inherited.get('font-size')) {
      fontSize =
        FONT_SIZES[size.value] ??
        (size.value === 'larger' ? parentSize * 1.2 : size.value === 'smaller' ? parentSize / 1.2 : undefined) ??
        toPixels(size.value, {em: parentSize, rem: rootSize, percent: parentSize, vw: screen.width / 100}) ??
        parentSize;
      if (report && FONT_SIZES[size.value] === undefined && !/^(larger|smaller)$/.test(size.value) && toPixels(size.value, {em: 1, rem: 1, percent: 1, vw: 1}) === undefined) {
        problems.add('error', `"font-size: ${size.value}" cannot be converted to pixels`, size.at);
      }
      values.set('font-size', {value: `${fontSize}px`, at: size.at});
    }

    // Browsers have another default size for `monospace`: 13 px instead of 16
    isSet ||= Boolean(size && size !== inherited.get('font-size') && /\d(px|pt|rem)|\(/i.test(size.value));
    const isMono = (family?: string) => family?.trim() === 'monospace';
    const family = values.get('font-family')?.value;
    if (!isSet && isMono(family) !== isMono(parent?.get('font-family'))) {
      fontSize *= isMono(family) ? 13 / 16 : 16 / 13;
      values.set('font-size', {value: `${fontSize}px`, at: values.get('font-family')!.at});
    }

    // Children inherit the computed length, except for a line height without unit
    for (const property of ['line-height', 'letter-spacing']) {
      const current = values.get(property);
      if (!current || current.value === 'normal' || /^[.\d]+$/.test(current.value)) continue;
      // `calc(1.5 / 1)` has no unit either
      if (property === 'line-height' && !/\d(%|[a-z])/i.test(current.value)) {
        const number = toPixels(current.value, {em: 0, rem: 0, percent: 0});
        if (number !== undefined) values.set(property, {value: String(number), at: current.at});
        continue;
      }
      const pixels = toPixels(current.value, {em: fontSize, rem: rootSize, percent: fontSize});
      if (pixels !== undefined) values.set(property, {value: `${pixels}px`, at: current.at});
    }

    const style = new Style(values, variables, fontSize, element === root ? fontSize : rootSize, problems);
    styles.set(element, style);
    for (const child of element.children) if (isElement(child)) compute(child, style, isSet);
  }

  compute(root);
  return styles;
}

/** The old presentation attributes that still make sense, as if they were CSS */
function readAttributes(element: Element, at: At): Rule[] {
  const {width, height, align, valign, bgcolor, dir} = element.attribs;
  const size = (value: string) => (/^\d+$/.test(value) ? `${value}px` : value);
  const pairs: [string, string | undefined][] = [
    ['width', width && size(width)],
    ['height', height && element.name !== 'img' ? size(height) : undefined],
    ['text-align', align],
    ['vertical-align', valign],
    ['background-color', bgcolor],
    ['direction', dir?.toLowerCase()],
  ];
  const declarations = pairs
    .filter((pair): pair is [string, string] => Boolean(pair[1]))
    .map(([property, value]) => ({property, value, important: false, at}));
  return declarations.length > 0 ? [{matches: () => true, specificity: 0, media: [], layer: [], declarations}] : [];
}

export const isGradient = (value: string) => /gradient$/.test(call(value)?.name ?? '');
