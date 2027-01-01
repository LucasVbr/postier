import type {Css, Raw} from '../mail.ts';
import {split, toPixels, writeSides} from '../values.ts';
import {isBlank, isBlock, isHidden, type WebBox, type WebNode} from '../web.ts';
import {checkMargins, outerWidth, padding, paint} from './box.ts';
import {vary, type Context} from './context.ts';
import {attributes, css} from './html.ts';
import {inlineHtml, textCss} from './text.ts';

/** Lists and tables of data already work in mails: they stay as they are, with their style on each element */
export function rawBlock(box: WebBox, context: Context): {block: Raw; top: number; bottom: number} {
  // The margins of the first and last items merge with the ones of the list
  const items = box.tag === 'table' ? [] : box.children.filter((child): child is WebBox => child.kind === 'box' && !isHidden(child));
  const inside = padding(box.style, context.width);
  const first = inside[0] === 0 ? items[0] : undefined;
  const last = inside[2] === 0 ? items.at(-1) : undefined;
  return {
    block: {kind: 'raw', html: write(box, context, {root: true, first, last})},
    top: Math.max(box.style.px('margin-top', context.width), first?.style.px('margin-top') ?? 0),
    bottom: Math.max(box.style.px('margin-bottom', context.width), last?.style.px('margin-bottom') ?? 0),
  };
}

type Edges = {root?: boolean; first?: WebBox; last?: WebBox; bullet?: string};

function write(node: WebNode, context: Context, {root, first, last, bullet}: Edges = {}): string {
  if (isHidden(node) || isBlank(node) || node.kind === 'text') return '';

  const {tag, style, children} = node;
  checkMargins(style, context.width);
  const display = style.get('display');
  if (/flex$|grid$/.test(display)) {
    context.problems.add('error', `"display: ${display}" is not supported inside a list or a table`, style.at('display'));
  }

  const isStructure = /^(table|thead|tbody|tfoot|tr|ul|ol|caption|colgroup|col)$/.test(tag);
  const values: Css = {};
  if (!root || tag === 'table') {
    const margins = ['top', 'right', 'bottom', 'left'].map((side) => (root || (side === 'top' && node === first) || (side === 'bottom' && node === last) ? 0 : Math.round(style.px(`margin-${side}`))));
    if (margins.some(Boolean) || /^(p|h\d|ul|ol|blockquote|pre)$/.test(tag)) values.margin = writeSides(margins);
  } else values.margin = '0';

  if (!/^(tr|thead|tbody|tfoot)$/.test(tag)) {
    const inside = padding(style, context.width);
    if (inside.some(Boolean) || /^(td|th|ul|ol)$/.test(tag)) values.padding = writeSides(inside);
  }
  Object.assign(values, paint(style, context.behind));
  if (/^(td|th)$/.test(tag) && style.get('vertical-align') !== 'middle') values['vertical-align'] = style.get('vertical-align');
  if (/^(ul|ol)$/.test(tag) || (tag === 'li' && style.get('list-style-type') !== bullet)) values['list-style-type'] = style.get('list-style-type');
  if (!isStructure) Object.assign(values, filterText(textCss(style, context.behind)));

  let extra = '';
  if (/^(table|td|th)$/.test(tag)) {
    const value = style.get('width');
    const width = value.endsWith('%') ? undefined : style.length('width');
    if (width !== undefined) extra += ` width="${Math.round(tag === 'table' ? outerWidth(style, width) : width)}"`;
    else if (value.endsWith('%')) extra += ` width="${value}"`;
  }
  if (tag === 'table') {
    const collapse = style.get('border-collapse');
    const [across = 0, down = across] = collapse === 'collapse' ? [] : split(style.get('border-spacing')).map((size) => Math.round(toPixels(size, style.units) ?? 0));
    extra += ` cellpadding="0" cellspacing="${across}" border="0"`;
    values['border-collapse'] = collapse;
    if (style.get('table-layout') === 'fixed') values['table-layout'] = 'fixed';
    // The attribute only holds one number
    if (down !== across) values['border-spacing'] = `${across}px ${down}px`;
  }
  if (values['background-color']) extra += ` bgcolor="${values['background-color']}"`;

  // Blocks inside a cell or a list item are written one by one, text goes on a single line
  const inner = isStructure || children.some(isBlock)
    ? children.map((child) => (child.kind === 'text' ? inlineHtml([child], style, context) : isStructure || isBlock(child) ? write(child, context, {first, last, bullet: style.get('list-style-type')}) : inlineHtml([child], style, context))).join('')
    : inlineHtml(children, style, context).trim();
  const className = vary(node, context, (variant) => ({...(isStructure ? {} : textCss(variant, context.behind)), ...paint(variant, context.behind, true)}));
  const name = /^(table|thead|tbody|tfoot|tr|td|th|caption|ul|ol|li|p|h\d|dl|dt|dd)$/.test(tag) ? tag : 'div';
  return `<${name}${attributes(node)}${extra}${className ? ` class="${className}"` : ''}${css(values)}>${inner}</${name}>`;
}

const filterText = (values: Css) =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value !== 'normal' && value !== 'none'));
