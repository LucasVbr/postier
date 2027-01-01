import type {Css, Valign} from '../mail.ts';
import {isGradient, type Side, type Style} from '../style.ts';
import {call, split, toColor} from '../values.ts';

const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];

export const borderWidth = (style: Style, side: Side) =>
  /^(none|hidden|auto)$/.test(style.get(`border-${side}-style`)) ? 0 : style.px(`border-${side}-width`);

export const padding = (style: Style, width = 0) => SIDES.map((side) => Math.round(style.px(`padding-${side}`, width)));

/** What a box adds around its content: padding and border */
export function edges(style: Style, width = 0) {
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
  const result = toColor(value === 'currentcolor' || value === 'currentColor' ? style.get('color') : value, behind);
  if (!result) style.report('error', `"${property}: ${value}" is not a color postier can convert`, property);
  return result ?? '#000000';
}

/** Background, border and decoration of a box. `all` also writes what is absent, to compare two screens. */
export function paint(style: Style, behind: string, all = false): Css {
  const css: Css = {};
  const background = color(style, 'background-color', behind);
  const image = style.get('background-image');

  if (background !== 'transparent') css['background-color'] = background;
  else if (isGradient(image)) {
    // Clients without gradients show its first color
    const first = split(call(image)!.args, ',').map((stop) => toColor(split(stop)[0]!, behind)).find(Boolean);
    if (first) css['background-color'] = first;
  } else if (image !== 'none') style.report('warning', 'add a background-color: some clients do not show background images', 'background-image');
  else if (all) css['background-color'] = 'transparent';

  if (image !== 'none') {
    css['background-image'] = image.replaceAll('"', "'");
    for (const property of ['background-size', 'background-position', 'background-repeat']) if (style.has(property)) css[property] = style.get(property);
  }

  const borders = SIDES.map((side) => {
    const width = borderWidth(style, side);
    return width > 0 ? `${width}px ${style.get(`border-${side}-style`)} ${color(style, `border-${side}-color`, behind)}` : 'none';
  });
  if (borders.every((border) => border === borders[0])) {
    if (borders[0] !== 'none' || all) css.border = borders[0]!;
  } else SIDES.forEach((side, i) => (borders[i] !== 'none' || all) && (css[`border-${side}`] = borders[i]!));

  for (const [property, value] of style.entries()) {
    if (/^border-.*radius$/.test(property) || property === 'box-shadow' || property === 'opacity' || property === 'overflow') css[property] = value;
  }
  return css;
}

export const toValign = (value: string): Valign =>
  /center|middle/.test(value) ? 'middle' : /end|bottom/.test(value) ? 'bottom' : value === 'baseline' ? 'baseline' : 'top';
