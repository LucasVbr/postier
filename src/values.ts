/** Small helpers to read CSS values */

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

export type Units = {em: number; rem: number; percent: number};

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

/** Email clients only agree on #rrggbb: transparency is blended with the color behind. Undefined if unreadable. */
export function toColor(value: string, behind = '#ffffff'): string | undefined {
  const color = value.trim().toLowerCase();
  let rgb: number[] | undefined;
  let alpha = 1;

  if (/^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.test(color)) {
    const long = color.length < 6 ? `#${[...color.slice(1)].map((char) => char + char).join('')}` : color;
    rgb = fromHex(long);
    if (long.length === 9) alpha = parseInt(long.slice(7), 16) / 255;
  } else if (/^[a-z]+$/.test(color)) {
    return color;
  } else {
    const fn = call(color);
    if (!fn) return undefined;
    const args = fn.args.split(/[\s,/]+/).filter(Boolean);
    const read = (i: number, percent: number) => {
      const arg = args[i] ?? '0';
      return arg.endsWith('%') ? (parseFloat(arg) / 100) * percent : arg === 'none' ? 0 : parseFloat(arg);
    };
    if (args[3] !== undefined) alpha = read(3, 1);

    if (fn.name === 'rgb' || fn.name === 'rgba') rgb = [read(0, 255), read(1, 255), read(2, 255)];
    else if (fn.name === 'hsl' || fn.name === 'hsla') {
      rgb = hslToRgb(((parseFloat(args[0] ?? '0') % 360) + 360) % 360, parseFloat(args[1] ?? '0') / 100, parseFloat(args[2] ?? '0') / 100);
    } else if (fn.name === 'oklab') rgb = oklabToRgb(read(0, 1), read(1, 0.4), read(2, 0.4));
    else if (fn.name === 'oklch') {
      const [chroma, hue] = [read(1, 0.4), (read(2, 360) * Math.PI) / 180];
      rgb = oklabToRgb(read(0, 1), chroma * Math.cos(hue), chroma * Math.sin(hue));
    }
  }

  if (!rgb || rgb.some(Number.isNaN)) return undefined;
  if (alpha < 1) {
    const back = /^#[\da-f]{6}$/.test(behind) ? fromHex(behind) : [255, 255, 255];
    rgb = rgb.map((channel, i) => channel * alpha + back[i]! * (1 - alpha));
  }
  return toHex(rgb);
}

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
