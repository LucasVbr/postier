import type {Css, Valign} from '../mail.ts';
import {isGradient, type Side, type Style} from '../style.ts';
import {call, resolveLengths, roundWidths, split, toColor, toPixels, toRgba} from '../values.ts';

const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];

export const borderWidth = (style: Style, side: Side) =>
  /^(none|hidden|auto)$/.test(style.get(`border-${side}-style`)) ? 0 : style.px(`border-${side}-width`);

export function padding(style: Style, width = 0): number[] {
  const [top, right, bottom, left] = SIDES.map((side) => style.px(`padding-${side}`, width)) as [number, number, number, number];
  // 8.5 px above and below make 17, not 18
  const [above, below] = roundWidths([top, bottom]) as [number, number];
  return [above, Math.round(right), below, Math.round(left)];
}

export type Sides = Record<Side, number>;

/** What a box adds around its content: padding and border */
export function edges(style: Style, width = 0): Sides {
  const [top, right, bottom, left] = padding(style, width) as [number, number, number, number];
  return {
    top: top + borderWidth(style, 'top'),
    right: right + borderWidth(style, 'right'),
    bottom: bottom + borderWidth(style, 'bottom'),
    left: left + borderWidth(style, 'left'),
  };
}

/** Rule for `box-sizing`: the full width of a box from its CSS width */
export function outerWidth(style: Style, size: number, width = 0): number {
  const {left, right} = edges(style, width);
  return style.get('box-sizing') === 'border-box' ? Math.max(size, left + right) : size + left + right;
}

/** Reads a color, and reports it if it can't be written for a mail */
export function color(style: Style, property: string, behind: string): string {
  const value = style.get(property);
  const result = toColor(value.replace(/currentcolor/gi, style.get('color')), behind);
  if (!result) style.report('error', `"${property}: ${value}" is not a color postier can convert`, property);
  return result ?? '#000000';
}

/** Margins that pull a box out of its parent. Only a row of columns can follow them: see `layoutRow`. */
export function checkMargins(style: Style, width: number, sides: Side[] = SIDES) {
  for (const side of sides) {
    const property = `margin-${side}`;
    if (style.get(property) !== 'auto' && style.px(property, width) <= -0.5) {
      style.report('error', `"${property}: ${style.get(property)}" is impossible in a mail: margins can't be negative`, property);
    }
  }
}

/** Writes each shadow with pixels and rgba(), and without the invisible ones that frameworks leave */
export function shadow(style: Style, property: 'box-shadow' | 'text-shadow'): string {
  const layers = split(style.get(property).replace(/currentcolor/gi, style.get('color')), ',').flatMap((layer) => {
    const parts = split(resolveLengths(layer, style.units));
    const color = parts.findIndex((part) => /^(#|[a-z])/i.test(part) && part !== 'inset');
    const value = color < 0 ? undefined : toRgba(parts[color]!);
    if (value === 'transparent' || parts.filter((part) => /^[+-]?[.\d]/.test(part)).every((part) => parseFloat(part) === 0)) return [];
    if (value) parts[color] = value;
    return [parts.join(' ')];
  });
  return layers.join(',') || 'none';
}

/** The layers of a background that show something, and their size and place */
function backgroundImage(style: Style): {image: string} & Css {
  const images = split(style.get('background-image'), ',');
  const properties = ['background-size', 'background-position', 'background-repeat'].filter((property) => style.has(property));
  const layers = images.map((image, i) => ({
    // The style is written between double quotes
    image: image.replace(/url\("([^"]*)"\)/g, (_, address: string) => `url('${address.replaceAll("'", '%27')}')`).replaceAll('"', "'"),
    values: properties.map((property) => {
      const values = split(style.get(property), ',');
      return split(values[i % values.length] ?? '').map((part) => {
        if (!/^(calc|min|max|clamp)\(/.test(part)) return part;
        return part.includes('%') ? `${toPixels(part, {...style.units, percent: 100}) ?? 0}%` : resolveLengths(part, style.units);
      }).join(' ');
    }),
  })).filter(({image, values}) => image !== 'none' && !/^0(%|px)?$/.test(values[properties.indexOf('background-size')] ?? ''));

  const join = (n: number) => {
    const values = layers.map(({values}) => values[n]!);
    return values.every((value) => value === values[0]) ? values[0]! : values.join(', ');
  };
  return {
    image: layers.map(({image}) => image).join(', ') || 'none',
    ...(layers.length > 0 ? Object.fromEntries(properties.map((property, n) => [property, join(n)])) : {}),
  };
}

/** Background, border and decoration of a box. `all` also writes what is absent, to compare two screens. */
export function paint(style: Style, behind: string, all = false): Css {
  const css: Css = {};
  const background = color(style, 'background-color', behind);
  const {image, ...placement} = backgroundImage(style);

  if (background !== 'transparent') css['background-color'] = background;
  else if (isGradient(image)) {
    // Clients without gradients show its first color
    const first = split(call(image)!.args, ',').map((stop) => toColor(split(stop)[0]!, behind)).find(Boolean);
    if (first) css['background-color'] = first;
  } else if (image !== 'none') style.report('warning', 'add a background-color: some clients do not show background images', 'background-image');
  else if (all) css['background-color'] = 'transparent';

  if (image !== 'none') {
    css['background-image'] = image;
    Object.assign(css, placement);
  }

  const borders = SIDES.map((side) => {
    const width = borderWidth(style, side);
    return width > 0 ? `${width}px ${style.get(`border-${side}-style`)} ${color(style, `border-${side}-color`, behind)}` : 'none';
  });
  if (borders.every((border) => border === borders[0])) {
    if (borders[0] !== 'none' || all) css.border = borders[0]!;
  } else SIDES.forEach((side, i) => (borders[i] !== 'none' || all) && (css[`border-${side}`] = borders[i]!));

  for (const [property, value] of style.entries()) {
    if (/^border-.*radius$/.test(property)) css[property] = value.split('/').map((part) => split(part).map((size) => resolveLengths(size, style.units)).join(' ')).join(' / ');
    else if (property === 'opacity' || property === 'overflow') css[property] = value;
    else if (property === 'box-shadow' && (shadow(style, property) !== 'none' || all)) css[property] = shadow(style, property);
  }
  return css;
}

export const toValign = (value: string): Valign =>
  /center|middle/.test(value) ? 'middle' : /end|bottom/.test(value) ? 'bottom' : value === 'baseline' ? 'baseline' : 'top';
