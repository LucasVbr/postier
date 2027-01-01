import {edges, outerWidth} from './rules/box.ts';
import type {Style} from './style.ts';
import {isBlank, isBlock, isHidden, type WebBox, type WebNode} from './web.ts';

/**
 * A mail has no layout engine to ask "how wide is this text?", so widths are estimated from the letters.
 * These are the widths of Arial, in thousandths of the font size.
 */
const WIDTHS: [string, number][] = [
  ["ijl'|", 222], [' !,./:;I[]\\ft', 278], ['-r()`{}', 333], ['ckszvxyJ', 500], ['"*', 370],
  ['abdeghnopqu0123456789L#$?_', 556], ['+<=>~FTZ', 600], ['ABEKPSVXY&', 667], ['CDHNRUw', 722],
  ['GOQ', 778], ['Mm', 833], ['%', 889], ['W@', 980],
];
const LETTERS = new Map(WIDTHS.flatMap(([letters, width]) => [...letters].map((letter) => [letter, width] as const)));

export function textWidth(text: string, style: Style): number {
  const size = style.fontSize;
  const mono = /mono|courier|consolas/i.test(style.get('font-family'));
  const bold = /bold|[6-9]00/.test(style.get('font-weight')) ? 1.07 : 1;
  const shown = style.get('text-transform') === 'uppercase' ? text.toUpperCase() : text;
  const plain = [...shown.normalize('NFD').replace(/\p{M}/gu, '')];
  const letters = plain.reduce((sum, letter) => sum + (mono ? 600 : (LETTERS.get(letter) ?? (letter > '\u2000' ? 1000 : 600))), 0);
  return (letters / 1000) * size * bold + plain.length * (style.get('letter-spacing') === 'normal' ? 0 : style.px('letter-spacing'));
}

type Mode = 'max' | 'min';

/** Width of lines of text: the longest line, or the longest word */
function inlineWidth(nodes: WebNode[], style: Style, mode: Mode): number {
  let longest = 0;
  let line = 0;
  const end = () => {
    longest = Math.max(longest, line);
    line = 0;
  };

  const add = (node: WebNode, style: Style) => {
    if (isHidden(node)) return;
    if (node.kind === 'text') {
      const text = node.text.replace(/\s+/g, ' ');
      if (mode === 'max') line += textWidth(text, style);
      else for (const word of text.split(' ')) longest = Math.max(longest, textWidth(word, style));
    } else if (node.tag === 'br') end();
    else if (node.tag === 'img' || node.style.get('display').startsWith('inline-')) {
      const width = contentWidth(node, mode);
      if (mode === 'max') line += width;
      else longest = Math.max(longest, width);
    } else node.children.forEach((child) => add(child, node.style));
  };
  nodes.forEach((node) => add(node, style));
  end();
  return longest;
}

/** Width a box takes when nothing forces it: `max` on a single line, `min` with a line break at every word */
export function contentWidth(box: WebBox, mode: Mode, ignoreWidth = false): number {
  const {style, children} = box;
  const margins = style.px('margin-left') * Number(style.get('margin-left') !== 'auto') + style.px('margin-right') * Number(style.get('margin-right') !== 'auto');
  const fixed = (ignoreWidth && box.tag !== 'img') || style.get('width').endsWith('%') ? undefined : style.length('width');
  if (fixed !== undefined) return outerWidth(style, fixed) + margins;
  if (box.tag === 'img') return margins;

  const display = style.get('display');
  const shown = children.filter((child) => !isHidden(child) && !isBlank(child));
  const widths = () => shown.map((child) => (child.kind === 'text' ? inlineWidth([child], style, mode) : contentWidth(child, mode)));
  let width: number;

  if (/flex$/.test(display) && !style.get('flex-direction').startsWith('column')) {
    const wraps = style.get('flex-wrap') !== 'nowrap';
    width = mode === 'min' && wraps ? Math.max(0, ...widths()) : widths().reduce((a, b) => a + b, 0) + style.px('column-gap') * Math.max(0, shown.length - 1);
  } else if (shown.some(isBlock) || /flex$|grid$/.test(display)) width = Math.max(0, ...widths());
  else width = inlineWidth(children, style, mode);

  const {left, right} = edges(style);
  return Math.ceil(width) + left + right + margins;
}
