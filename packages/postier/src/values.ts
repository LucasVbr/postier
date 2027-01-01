/** Small helpers to read CSS values */
import {NAMES} from './colors.ts';

/** Splits on a separator, but not inside parentheses or quotes */
export function split(value: string, separator: ' ' | ',' | '/' = ' '): string[] {
  const parts: string[] = [];
  let part = '';
  let depth = 0;
  let quote = '';

  for (const char of value) {
    if (quote) {
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '(') depth++;
    else if (char === ')') depth--;
    else if (depth === 0 && (separator === ' ' ? /\s/.test(char) : char === separator)) {
      if (part.trim()) parts.push(part.trim());
      part = '';
      continue;
    }
    part += char;
  }
  if (part.trim()) parts.push(part.trim());
  return parts;
}

/** Writes four sides the short way: `8px`, `8px 12px` or `8px 12px 4px 0` */
export function writeSides(sides: number[]): string {
  const [top, right, bottom, left] = sides.map((side) => (side ? `${side}px` : '0'));
  if (right !== left) return [top, right, bottom, left].join(' ');
  if (top !== bottom) return [top, right, bottom].join(' ');
  return top === right ? top! : `${top} ${right}`;
}

/** Reads `name(arguments)` */
export function call(value: string): {name: string; args: string} | undefined {
  const match = /^([a-z-]+)\((.*)\)$/is.exec(value.trim());
  return match ? {name: match[1]!.toLowerCase(), args: match[2]!} : undefined;
}

export type Units = {em: number; rem: number; percent: number; vw?: number};

/** Converts a length to pixels, including calc(), min(), max() and clamp(). Returns undefined if it can't. */
export function toPixels(value: string, units: Units): number | undefined {
  const tokens = value.toLowerCase().match(/[a-z-]+\(|[+-]?(?:\d*\.)?\d+(?:[a-z]+|%)?|[()+*/,-]|\S+/g) ?? [];
  let position = 0;
  let failed = false;

  const fail = () => {
    failed = true;
    return 0;
  };

  function number(token: string): number {
    if (token === 'infinity') return 9999;
    const match = /^([+-]?(?:\d*\.)?\d+)([a-z]+|%)?$/.exec(token);
    if (!match) return fail();
    const amount = Number(match[1]);
    switch (match[2]) {
      case undefined:
      case 'px':
        return amount;
      case 'em':
        return amount * units.em;
      case 'rem':
        return amount * units.rem;
      case '%':
        return (amount * units.percent) / 100;
      case 'pt':
        return (amount * 4) / 3;
      case 'vw':
        return units.vw === undefined ? fail() : amount * units.vw;
      case 'ch':
        return (amount * units.em) / 2;
      default:
        return fail();
    }
  }

  function factor(): number {
    const token = tokens[position++];
    if (token === undefined) return fail();
    if (token === '(' || token === 'calc(') {
      const result = sum();
      if (tokens[position++] !== ')') fail();
      return result;
    }
    if (token === 'min(' || token === 'max(' || token === 'clamp(') {
      const args = [sum()];
      while (tokens[position] === ',') {
        position++;
        args.push(sum());
      }
      if (tokens[position++] !== ')') fail();
      if (token === 'min(') return Math.min(...args);
      if (token === 'max(') return Math.max(...args);
      return Math.max(args[0]!, Math.min(args[1] ?? 0, args[2] ?? 0));
    }
    return number(token);
  }

  function product(): number {
    let result = factor();
    while (tokens[position] === '*' || tokens[position] === '/') {
      result = tokens[position++] === '*' ? result * factor() : result / factor();
    }
    return result;
  }

  function sum(): number {
    let result = product();
    while (tokens[position] === '+' || tokens[position] === '-') {
      result = tokens[position++] === '+' ? result + product() : result - product();
    }
    return result;
  }

  const result = sum();
  return failed || position < tokens.length || !Number.isFinite(result) ? undefined : result;
}

const clamp = (value: number) => Math.round(Math.max(0, Math.min(255, value)));
const toHex = (rgb: number[]) => `#${rgb.map((value) => clamp(value).toString(16).padStart(2, '0')).join('')}`;

const fromHex = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function oklabToRgb(l: number, a: number, b: number) {
  const [L, M, S] = [
    (l + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    (l - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    (l - 0.0894841775 * a - 1.291485548 * b) ** 3,
  ] as const;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ].map((value) => 255 * (value <= 0.0031308 ? 12.92 * value : 1.055 * Math.max(value, 0) ** (1 / 2.4) - 0.055));
}

function hslToRgb(h: number, s: number, l: number) {
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  });
}

function rgbToOklab(rgb: number[]) {
  const [r, g, b] = rgb.map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const [l, m, s] = [
    Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b),
  ] as const;
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

type Color = {rgb: number[]; alpha: number};

/** `color-mix(in oklab, red 30%, blue)` */
function mixColors(args: string): Color | undefined {
  const [space = '', ...sides] = split(args, ',');
  const colors = sides.map((side) => {
    const parts = split(side);
    const share = parts.find((part) => /%$|^calc\(/.test(part));
    return {
      color: readColor(parts.filter((part) => part !== share).join(' ')),
      share: share === undefined ? undefined : toPixels(share, {em: 0, rem: 0, percent: 1}),
    };
  });
  const [a, b] = colors;
  if (colors.length !== 2 || !a?.color || !b?.color) return undefined;

  const first = a.share ?? (b.share === undefined ? 0.5 : 1 - b.share);
  const second = b.share ?? 1 - first;
  const total = first + second;
  if (total <= 0) return undefined;
  const [p, q] = [first / total, second / total];
  const alpha = a.color.alpha * p + b.color.alpha * q;
  if (alpha === 0) return {rgb: [0, 0, 0], alpha: 0};

  // Every space but sRGB is mixed in oklab, which is close enough to see no difference
  const linear = /\bsrgb\b/.test(space);
  const [x, y] = [a.color.rgb, b.color.rgb].map((rgb) => (linear ? rgb : rgbToOklab(rgb))) as [number[], number[]];
  const mixed = x.map((value, i) => (value * a.color!.alpha * p + y[i]! * b.color!.alpha * q) / alpha);
  return {
    rgb: linear ? mixed : oklabToRgb(mixed[0]!, mixed[1]!, mixed[2]!),
    alpha: alpha * Math.min(1, total),
  };
}

function readColor(value: string): Color | undefined {
  const color = value.trim().toLowerCase();
  if (color === 'transparent') return {rgb: [0, 0, 0], alpha: 0};
  const named = NAMES[color];
  if (named) return {rgb: fromHex(named), alpha: 1};

  if (/^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.test(color)) {
    const long = color.length < 6 ? `#${[...color.slice(1)].map((char) => char + char).join('')}` : color;
    return {rgb: fromHex(long), alpha: long.length === 9 ? parseInt(long.slice(7), 16) / 255 : 1};
  }

  const fn = call(color);
  if (!fn) return undefined;
  if (fn.name === 'color-mix') return mixColors(fn.args);

  const args = split(fn.args.replaceAll(',', ' ').replace(/\/(?![^(]*\))/g, ' '));
  const read = (i: number, percent: number) => {
    const arg = args[i] ?? '0';
    if (arg === 'none') return 0;
    if (arg.startsWith('calc(')) return toPixels(arg, {em: 0, rem: 0, percent}) ?? NaN;
    return arg.endsWith('%') ? (parseFloat(arg) / 100) * percent : parseFloat(arg);
  };
  const alpha = args[3] === undefined ? 1 : Math.max(0, Math.min(1, read(3, 1)));
  let rgb: number[] | undefined;

  if (fn.name === 'rgb' || fn.name === 'rgba') rgb = [read(0, 255), read(1, 255), read(2, 255)];
  else if (fn.name === 'hsl' || fn.name === 'hsla') {
    // Saturation and lightness are percentages, even without the sign
    const part = (i: number) => (args[i]?.endsWith('%') || args[i]?.startsWith('calc(') ? read(i, 1) : read(i, 1) / 100);
    rgb = hslToRgb(((read(0, 360) % 360) + 360) % 360, part(1), part(2));
  } else if (fn.name === 'oklab') rgb = oklabToRgb(read(0, 1), read(1, 0.4), read(2, 0.4));
  else if (fn.name === 'oklch') {
    const [chroma, hue] = [read(1, 0.4), (read(2, 360) * Math.PI) / 180];
    rgb = oklabToRgb(read(0, 1), chroma * Math.cos(hue), chroma * Math.sin(hue));
  }
  return rgb && !rgb.some(Number.isNaN) && !Number.isNaN(alpha) ? {rgb, alpha} : undefined;
}

/** Email clients only agree on #rrggbb: transparency is blended with the color behind. Undefined if unreadable. */
export function toColor(value: string, behind = '#ffffff'): string | undefined {
  const name = value.trim().toLowerCase();
  if (name === 'transparent' || NAMES[name]) return name;
  const color = readColor(value);
  if (!color) return undefined;
  if (color.alpha === 0) return 'transparent';
  const back = color.alpha < 1 ? (readColor(behind)?.rgb ?? [255, 255, 255]) : [0, 0, 0];
  return toHex(color.rgb.map((channel, i) => channel * color.alpha + back[i]! * (1 - color.alpha)));
}

/** The same color with its transparency, for the properties that only modern clients read */
export function toRgba(value: string): string | undefined {
  const color = readColor(value);
  if (!color) return undefined;
  if (color.alpha === 0) return 'transparent';
  return color.alpha === 1 ? toHex(color.rgb) : `rgba(${color.rgb.map(clamp).join(',')},${Math.round(color.alpha * 1000) / 1000})`;
}

/** Lengths and math written in pixels, in a value that is copied as it is */
export const resolveLengths = (value: string, units: Units): string =>
  split(value, ',').map((layer) =>
    split(layer).map((part) => (/^(calc|min|max|clamp)\(|^[+-]?[.\d]+(rem|em)$/i.test(part) ? `${Math.round((toPixels(part, units) ?? 0) * 100) / 100}px` : part)).join(' '),
  ).join(', ');

/** Rounds widths to whole pixels without changing their sum: the largest remainders get the missing pixels */
export function roundWidths(widths: number[]): number[] {
  const rounded = widths.map((width) => Math.floor(width + 1e-6));
  let missing = Math.round(widths.reduce((a, b) => a + b, 0)) - rounded.reduce((a, b) => a + b, 0);
  const order = widths.map((width, i) => [width - rounded[i]!, i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (missing-- <= 0) break;
    rounded[i]!++;
  }
  return rounded;
}
