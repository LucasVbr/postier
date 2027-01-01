import type {Align, Block, Button, Css, Frame, Image} from '../mail.ts';
import {contentWidth} from '../measure.ts';
import type {Style} from '../style.ts';
import {writeSides} from '../values.ts';
import {isAtomic, isBlank, isBlock, isHidden, type WebBox, type WebNode} from '../web.ts';
import {borderWidth, checkMargins, edges, outerWidth, padding, paint, toValign} from './box.ts';
import {columns, type Placed} from './columns.ts';
import {hidden, vary, type Context} from './context.ts';
import {isRow, layoutFlex, readPull} from './flex.ts';
import {layoutGrid} from './grid.ts';
import {attributes, css as toCss} from './html.ts';
import {rawBlock} from './raw.ts';
import {checkImage, imageWidth, inlineHtml, textBlock, textCss} from './text.ts';

/** Blocks, and the margins that stick out of them */
export type Flow = {blocks: Block[]; top: number; bottom: number};

export type Options = {
  /** In a cell that already has the right width */
  item?: boolean;
  /** As wide as its content, placed with `align` */
  fit?: boolean;
  align?: string;
  /** The body: its color already fills the window around the mail */
  page?: boolean;
};

export const spacer = (height: number): Block[] => (height > 0 ? [{kind: 'spacer', height: Math.round(height)}] : []);

export const toAlign = (value = 'left'): Align => (/center/.test(value) ? 'center' : /end|right/.test(value) ? 'right' : 'left');

/** Rule for normal pages: blocks below one another. Touching margins merge, and only the biggest one stays. */
export function layoutFlow(nodes: WebNode[], owner: WebBox, context: Context): Flow {
  const blocks: Block[] = [];
  let first: number | undefined;
  let margin = 0;

  const add = (flow: Flow) => {
    if (flow.blocks.length === 0) return;
    if (first === undefined) first = flow.top;
    else blocks.push(...spacer(Math.max(margin, flow.top)));
    blocks.push(...flow.blocks);
    margin = flow.bottom;
  };

  let line: WebNode[] = [];
  const endLine = () => {
    const shown = line.filter((node) => !isHidden(node) && !isBlank(node));
    if (shown.length > 0) {
      add({blocks: shown.every(isAtomic) ? layoutLine(line, shown as WebBox[], owner, context) : [textBlock(line, owner, context)], top: 0, bottom: 0});
    }
    line = [];
  };

  for (const node of nodes) {
    if (isHidden(node)) continue;
    if (node.kind === 'box' && isBlock(node)) {
      endLine();
      add(layoutBlock(node, context));
    } else line.push(node);
  }
  endLine();
  return {blocks, top: first ?? 0, bottom: margin};
}

const lineHeight = (style: Style) => {
  const value = style.get('line-height');
  return value === 'normal' ? style.fontSize * 1.15 : /^[.\d]+$/.test(value) ? Number(value) * style.fontSize : style.px('line-height');
};

/** Height of a box with one line of text */
function boxHeight(style: Style, width: number): number {
  const {top, bottom} = edges(style, width);
  const size = style.length('height') ?? style.length('min-height') ?? 0;
  return Math.max(lineHeight(style) + top + bottom, style.get('box-sizing') === 'border-box' ? size : size + top + bottom);
}

/** Rule for `inline-block`: buttons or images on the same line */
function layoutLine(nodes: WebNode[], boxes: WebBox[], owner: WebBox, context: Context): Block[] {
  const align = toAlign(owner.style.get('text-align'));
  const withMargins = (flow: Flow) => [...spacer(flow.top), ...flow.blocks, ...spacer(flow.bottom)];
  if (boxes.length === 1) {
    // A small box, such as a badge, sits at the bottom of a line that is as tall as the text around
    const [box] = boxes as [WebBox];
    const missing = box.tag === 'img' || box.children.some(isBlock) ? 0 : Math.round(lineHeight(owner.style) - boxHeight(box.style, context.width));
    return [...spacer(missing), ...withMargins(layoutBlock(box, context, {fit: true, align}))];
  }

  const space = nodes.some(isBlank) ? Math.round(owner.style.fontSize * 0.25) : 0;
  const widths = boxes.map((box) => Math.min(box.tag === 'img' ? imageWidth(box, context) : contentWidth(box, 'max'), context.width));
  const lines: Placed[][] = [[]];
  let used = 0;
  boxes.forEach((box, i) => {
    if (used > 0 && used + space + widths[i]! > context.width) {
      lines.push([]);
      used = 0;
    }
    const before = used > 0 ? space : 0;
    lines.at(-1)!.push({box, width: widths[i]!, before, fits: true, align: 'end'});
    used += before + widths[i]!;
  });

  return lines.map((items) => {
    const free = context.width - items.reduce((sum, item) => sum + item.before + item.width, 0);
    items[0]!.free = align === 'center' ? Math.floor(free / 2) : align === 'right' ? free : 0;
    return columns(items, context, []);
  });
}

/** Translates one box, whatever it is */
export function layoutBlock(box: WebBox, context: Context, options: Options = {}): Flow {
  const {style, tag} = box;
  const top = style.px('margin-top', context.width);
  const bottom = style.px('margin-bottom', context.width);

  if (style.get('display') === 'none') {
    context.problems.add('error', 'an element hidden on large screens and shown on small ones is not supported', box.at);
    return {blocks: [], top: 0, bottom: 0};
  }
  if (!isRow(style)) {
    checkMargins(style, context.width);
    for (const variant of box.variants) {
      for (const property of ['margin-top', 'margin-bottom']) {
        if (Math.abs(variant.px(property, context.width) - style.px(property, context.width)) >= 4 && variant.get('display') !== 'none') variant.report('warning', `"${property}: ${variant.get(property)}" is ignored: the space between blocks is the same on every screen`, property);
      }
    }
  }
  if (tag === 'img') return {blocks: [imageBlock(box, context, options)], top, bottom};
  if (isButton(box) && !context.link) return {blocks: [buttonBlock(box, context, options)], top, bottom};

  const isData = tag === 'table' || (/^(ul|ol)$/.test(tag) && style.get('list-style-type') !== 'none' && !/flex$|grid$/.test(style.get('display')));
  if (isData) {
    const {block, ...margins} = rawBlock(box, context);
    return {blocks: [block], ...margins};
  }

  return layoutContainer(box, tag === 'a' && box.attributes.href ? {...context, link: box} : context, options, top, bottom);
}

const isPulled = (style: Style, width: number) => !isRow(style) && Object.values(readPull(style, width)).some(Boolean);

/**
 * Rule for children with negative margins, such as the header of a card that touches its edges:
 * the padding of the parent goes to its children, and those ones get less of it.
 */
function spreadPadding(box: WebBox, width: number): WebBox {
  const shown = box.children.filter((child) => !isHidden(child) && !isBlank(child));
  const pulled = shown.filter((child): child is WebBox => child.kind === 'box' && isBlock(child) && isPulled(child.style, width));
  const {style} = box;
  const isSized = style.get('box-sizing') !== 'border-box' && (style.length('width') ?? style.length('max-width')) !== undefined;
  if (pulled.length === 0 || isSized || /flex$|grid$/.test(style.get('display'))) return box;

  const spaces = (own: Style) => ({left: Math.round(own.px('padding-left', width)), right: Math.round(own.px('padding-right', width)), top: Math.round(own.px('padding-top', width)), bottom: Math.round(own.px('padding-bottom', width))});
  const pull = (node: WebNode | undefined, screen?: number) =>
    node?.kind === 'box' && isBlock(node) ? readPull(screen === undefined ? node.style : node.variants[screen]!, width) : {top: 0, right: 0, bottom: 0, left: 0};
  const inside = spaces(style);
  const fits = pulled.every((child) => {
    const own = pull(child);
    return own.left <= inside.left && own.right <= inside.right && (own.top === 0 || (child === shown[0] && own.top <= inside.top)) && (own.bottom === 0 || (child === shown.at(-1) && own.bottom <= inside.bottom));
  });
  if (!fits) return box;

  const change = (own: Style, screen?: number) => {
    const {top, bottom} = spaces(own);
    return own.with({'padding-left': '0px', 'padding-right': '0px', 'padding-top': `${Math.max(0, top - pull(shown[0], screen).top)}px`, 'padding-bottom': `${Math.max(0, bottom - pull(shown.at(-1), screen).bottom)}px`});
  };
  const move = (own: Style, parent: Style) => {
    const {left, right} = spaces(parent);
    const side = (name: 'left' | 'right', space: number) => (own.get(`margin-${name}`) === 'auto' ? 'auto' : `${Math.max(0, Math.round(own.px(`margin-${name}`, width)) + space)}px`);
    const vertical = (name: 'top' | 'bottom') => `${Math.max(0, own.px(`margin-${name}`, width))}px`;
    return own.with({'margin-left': side('left', left), 'margin-right': side('right', right), 'margin-top': vertical('top'), 'margin-bottom': vertical('bottom')});
  };

  // Loose text needs a box of its own to have margins
  const children: WebNode[] = [];
  for (const child of box.children) {
    const last = children.at(-1);
    if (child.kind === 'box' && isBlock(child)) {
      children.push({...child, style: move(child.style, style), variants: child.variants.map((own, i) => move(own, box.variants[i]!))});
    } else if (last?.kind === 'box' && last.tag === '') last.children.push(child);
    else if (!isBlank(child)) {
      children.push({
        ...box, tag: '', attributes: {}, children: [child],
        style: move(style.anonymous(), style), variants: box.variants.map((own) => move(own.anonymous(), own)),
      });
    }
  }
  return {...box, style: change(style), variants: box.variants.map(change), children};
}

function layoutContainer(original: WebBox, context: Context, options: Options, top: number, bottom: number): Flow {
  const box = spreadPadding(original, context.width);
  const {style, children} = box;
  const auto = {left: style.get('margin-left') === 'auto', right: style.get('margin-right') === 'auto'};
  const left = auto.left ? 0 : Math.max(0, Math.round(style.px('margin-left', context.width)));
  const right = auto.right ? 0 : Math.max(0, Math.round(style.px('margin-right', context.width)));
  const available = Math.max(0, context.width - left - right);

  // Width of the box, then of its content
  const {top: edgeTop, right: edgeRight, bottom: edgeBottom, left: edgeLeft} = edges(style, context.width);
  const limit = (property: string) => {
    const size = style.length(property, context.width);
    return size === undefined ? undefined : outerWidth(style, size, context.width);
  };
  const fitting = options.fit || /^(fit|max)-content$/.test(style.get('width')) || (!options.item && /^inline-/.test(style.get('display')));
  const natural = fitting ? Math.min(contentWidth(box, 'max') - left - right, available) : available;
  const wanted = options.item ? available : (limit('width') ?? natural);
  const outer = Math.round(Math.min(Math.max(wanted, options.item ? 0 : (limit('min-width') ?? 0)), options.item ? Infinity : (limit('max-width') ?? Infinity), available));
  const width = Math.max(0, outer - edgeLeft - edgeRight);

  const painted = paint(style, context.behind);
  if (options.page) delete painted['background-color'];
  const inside: Context = {...context, width, behind: painted['background-color'] ?? context.behind};
  const display = style.get('display');
  const isFlow = !/flex$|grid$/.test(display);
  const content: Flow = isFlow
    ? layoutFlow(children, box, inside)
    : {blocks: /flex$/.test(display) ? layoutFlex(box, inside, readPull(style, context.width)) : layoutGrid(box, inside), top: 0, bottom: 0};

  if (isRow(style)) [top, bottom] = [Math.max(0, top), Math.max(0, bottom)];

  const spaces = padding(style, context.width);
  const size = style.length('height') ?? style.length('min-height');
  const height = size === undefined ? undefined : Math.round(style.get('box-sizing') === 'border-box' ? Math.max(0, size - edgeTop - edgeBottom) : size);
  const narrow = outer < available;
  const fits = fitting && narrow && style.length('width', context.width) === undefined;

  // The margins of the first and last children go through a box with nothing to stop them
  const open = isFlow && !fitting && !options.item && height === undefined;
  const openTop = open && edgeTop === 0;
  const openBottom = open && edgeBottom === 0;
  if (openTop) top = Math.max(top, content.top);
  else content.blocks.unshift(...spacer(content.top));
  if (openBottom) bottom = Math.max(bottom, content.bottom);
  else content.blocks.push(...spacer(content.bottom));

  const className = hidden(box, context);
  const needsFrame = Object.keys(painted).length > 0 || spaces.some(Boolean) || height !== undefined || narrow || className !== '' ||
    ['top', 'right', 'bottom', 'left'].some((side) => borderWidth(style, side as 'top') > 0);

  let blocks = content.blocks;
  if (needsFrame && (blocks.length > 0 || height !== undefined || Object.keys(painted).length > 0)) {
    const align = auto.left && auto.right ? 'center' : auto.left ? 'right' : toAlign(options.align);
    const center = /flex$/.test(display)
      ? style.get('flex-direction').startsWith('column') ? style.get('justify-content') : style.get('align-items')
      : 'start';
    const frame: Frame = {
      kind: 'frame',
      width: narrow && !fits ? outer : undefined,
      fit: fits,
      align,
      paint: painted,
      padding: spaces,
      height,
      valign: toValign(center),
      children: blocks,
      className,
      paintClass: options.page ? '' : vary(box, context, (variant) => paint(variant, context.behind, true)),
      paddingClass: vary(box, context, (variant): Css => ({padding: writeSides(padding(variant, context.width))})),
    };
    blocks = [frame];
  }

  if (left > 0 || right > 0) {
    blocks = [{
      kind: 'frame', fit: false, align: 'left', paint: {}, padding: [0, right, 0, left], valign: 'top', children: blocks, className: '', paintClass: '',
      paddingClass: vary(box, context, (variant): Css => {
        const side = (name: 'left' | 'right') => (variant.get(`margin-${name}`) === 'auto' ? 0 : Math.max(0, Math.round(variant.px(`margin-${name}`, context.width))));
        return {padding: writeSides([0, side('right'), 0, side('left')])};
      }),
    }];
  }
  return {blocks, top, bottom};
}

/** A link that looks like a button: a color, a border or some space around its text */
export function isButton({tag, style, attributes, children}: WebBox): boolean {
  if (tag !== 'a' || !attributes.href || style.get('display') === 'inline') return false;
  if (children.some((child) => isBlock(child) || (child.kind === 'box' && child.tag === 'img'))) return false;
  return padding(style).some(Boolean) || style.get('background-color') !== 'transparent' || style.get('background-image') !== 'none';
}

/** The padding of a button. Its height becomes padding too: links have no height in old Outlook. */
function buttonSpaces(style: Style, width: number): number[] {
  const spaces = padding(style, width);
  const size = style.length('height') ?? style.length('min-height');
  if (size === undefined) return spaces;

  const {top, bottom} = edges(style, width);
  const text = lineHeight(style);
  const missing = Math.round(style.get('box-sizing') === 'border-box' ? size - top - bottom - text : size - text);
  if (missing <= 0) return spaces;

  const above = /flex$/.test(style.get('display')) && style.get('align-items') === 'center' ? Math.floor(missing / 2) : 0;
  spaces[0]! += above;
  spaces[2]! += missing - above;
  return spaces;
}

function buttonBlock(box: WebBox, context: Context, options: Options): Button {
  const {style} = box;
  const painted = paint(style, context.behind);
  const behind = painted['background-color'] ?? context.behind;
  const isFlex = /flex$/.test(style.get('display'));
  const text = (variant: Style): Css => {
    const values = textCss(variant, behind);
    if (isFlex) values['text-align'] = toAlign(variant.get('justify-content'));
    return values;
  };

  const inline = /^inline-/.test(style.get('display'));
  const explicit = style.length('width', context.width);
  const natural = contentWidth(box, 'max');
  const full = options.item
    ? context.width > natural + 1
    : explicit !== undefined ? outerWidth(style, explicit) >= context.width : !options.fit && !inline;
  const spaces = buttonSpaces(style, context.width);

  // A fixed size becomes space around the text
  if (explicit !== undefined && !full) {
    const free = Math.max(0, outerWidth(style, explicit) - natural);
    spaces[1]! += Math.ceil(free / 2);
    spaces[3]! += Math.floor(free / 2);
  }

  return {
    kind: 'button',
    attributes: {href: box.attributes.href!, ...Object.fromEntries(['target', 'title'].flatMap((name) => (box.attributes[name] ? [[name, box.attributes[name]!]] : [])))},
    html: inlineHtml(box.children, style, {...context, behind}).trim(),
    css: text(style),
    paint: painted,
    padding: spaces,
    full,
    align: toAlign(options.align),
    className: vary(box, context, (variant) => ({...text(variant), padding: writeSides(buttonSpaces(variant, context.width))})),
    paintClass: vary(box, context, (variant) => paint(variant, context.behind, true)),
  };
}

function imageBlock(box: WebBox, context: Context, options: Options): Image {
  checkImage(box, context);
  const {style} = box;
  const auto = style.get('margin-left') === 'auto';
  const copied: Css = {};
  for (const [property, value] of Object.entries(paint(style, context.behind))) if (property !== 'background-color') copied[property] = value;

  return {
    kind: 'image',
    width: imageWidth(box, context),
    height: style.length('height') === undefined ? undefined : Math.round(style.px('height')),
    attributes: {src: box.attributes.src ?? '', alt: box.attributes.alt ?? '', ...(/^\d+$/.test(box.attributes.height ?? '') && !style.has('height') ? {height: box.attributes.height!} : {}), ...(box.attributes.title ? {title: box.attributes.title} : {})},
    css: copied,
    link: context.link ? attributes(context.link) + toCss({'text-decoration': 'none'}) : undefined,
    align: auto ? (style.get('margin-right') === 'auto' ? 'center' : 'right') : toAlign(options.align),
    className: hidden(box, context),
  };
}
