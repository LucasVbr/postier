import type {Block} from '../mail.ts';
import {contentWidth} from '../measure.ts';
import type {Style} from '../style.ts';
import {isBlank, isHidden, type WebBox, type WebNode} from '../web.ts';
import {edges, outerWidth} from './box.ts';
import {columns, type Placed, type Stacking} from './columns.ts';
import type {Context} from './context.ts';
import {layoutBlock, spacer} from './flow.ts';
import {shareWidth, type Item} from './sizes.ts';

/** The items of a flex container or a grid: each child is one, and so is each run of loose text */
export function findItems(container: WebBox): WebBox[] {
  const items: WebBox[] = [];
  let text: WebNode[] = [];
  const endText = () => {
    if (text.some((node) => !isBlank(node))) {
      items.push({
        ...container,
        tag: 'div',
        attributes: {},
        style: container.style.anonymous(),
        variants: container.variants.map((style) => style.anonymous()),
        children: text,
      });
    }
    text = [];
  };

  for (const child of container.children) {
    if (child.kind === 'text') text.push(child);
    else if (!isHidden(child) && child.tag !== 'br') {
      endText();
      items.push(child);
    }
  }
  endText();
  return items.sort((a, b) => Number(a.style.get('order')) - Number(b.style.get('order')));
}

const isRow = (style: Style) => /flex$/.test(style.get('display')) && !style.get('flex-direction').startsWith('column');

/** The screens where a row stops being one */
export function stackedScreens(container: WebBox, context: Context, isSideBySide: (style: Style) => boolean): Stacking {
  return container.variants.flatMap((style, i): Stacking => {
    if (isSideBySide(style) || style.get('display') === 'none') return [];
    return [[context.queries[i]!, /flex$|grid$/.test(style.get('display')) ? Math.round(style.px('row-gap')) : 0]];
  });
}

export function layoutFlex(container: WebBox, context: Context): Block[] {
  const items = findItems(container);
  if (items.length === 0) return [];
  return isRow(container.style) ? layoutRow(container, items, context) : layoutColumn(container, items, context);
}

/** Rule for `flex-direction: column`: blocks with `row-gap` between them. Margins don't merge here. */
function layoutColumn({style}: WebBox, items: WebBox[], context: Context): Block[] {
  if (style.get('flex-direction') === 'column-reverse') items.reverse();
  const gap = style.px('row-gap');

  return items.flatMap((item, i) => {
    const own = item.style.get('align-self');
    const align = own === 'auto' ? style.get('align-items') : own;
    const stretched = /^(normal|stretch)$/.test(align) && item.style.get('margin-left') !== 'auto';
    const flow = layoutBlock(
      item,
      context,
      stretched ? {} : {fit: true, align: item.style.get('margin-left') === 'auto' ? (item.style.get('margin-right') === 'auto' ? 'center' : 'end') : align},
    );
    return [...spacer((i > 0 ? gap : 0) + flow.top), ...flow.blocks, ...spacer(flow.bottom)];
  });
}

/** Rule for `flex-direction: row` */
function layoutRow(container: WebBox, items: WebBox[], context: Context): Block[] {
  const {style} = container;
  const reversed = style.get('flex-direction') === 'row-reverse';
  const gap = Math.round(style.px('column-gap', context.width));
  const sizes = items.map((item) => readSize(item, context));
  const wraps = style.get('flex-wrap') !== 'nowrap';

  // `flex-wrap`: a new line when the next item does not fit
  const lines: number[][] = [[]];
  let used = 0;
  sizes.forEach(({base, min}, i) => {
    const size = Math.max(base, min);
    if (wraps && lines.at(-1)!.length > 0 && used + gap + size > context.width) {
      lines.push([]);
      used = 0;
    }
    used += (lines.at(-1)!.length > 0 ? gap : 0) + size;
    lines.at(-1)!.push(i);
  });

  const stacking = stackedScreens(container, context, isRow);
  if (wraps && lines.some(({length}) => length > 1)) {
    // On a phone, a line would wrap again as soon as its items don't fit
    const widest = Math.max(...lines.filter(({length}) => length > 1).map((line) =>
      line.reduce((sum, i) => sum + Math.max(sizes[i]!.base, sizes[i]!.min), gap * (line.length - 1))));
    const needed = Math.ceil(widest + context.mail - context.width);
    if (needed > 320) stacking.push([`(max-width: ${Math.min(needed, context.mail)}px)`, Math.round(style.px('row-gap'))]);
  }

  return lines.flatMap((line, n) => {
    const widths = shareWidth(context.width - gap * (line.length - 1), line.map((i) => sizes[i]!));
    const free = Math.max(0, context.width - gap * (line.length - 1) - widths.reduce((a, b) => a + b, 0));
    const order = line.map((i, position) => ({i, position}));
    if (reversed) order.reverse();

    const spaces = justify(style.get('justify-content'), free, order.map(({i}) => items[i]!), reversed);
    const placed = order.map(({i, position}, index): Placed => {
      const item = items[i]!;
      const own = item.style.get('align-self');
      return {
        box: item,
        width: widths[position]!,
        before: index > 0 ? gap : 0,
        free: spaces[index]!,
        flexible: Math.abs(widths[position]! - sizes[i]!.base) > 1,
        fits: sizes[i]!.natural && widths[position]! >= sizes[i]!.base - 1,
        align: own === 'auto' ? style.get('align-items') : own,
      };
    });
    return [...spacer(n > 0 ? style.px('row-gap') : 0), columns(placed, context, stacking)];
  });
}

/** Reads `flex`, `width` and their limits. Sizes include margins, padding and borders. */
function readSize(item: WebBox, context: Context): Item & {natural: boolean} {
  const {style} = item;
  const margin = (side: 'left' | 'right') => (style.get(`margin-${side}`) === 'auto' ? 0 : style.px(`margin-${side}`, context.width));
  const margins = margin('left') + margin('right');
  const outer = (property: string) => {
    const size = style.length(property, context.width);
    return size === undefined ? undefined : outerWidth(style, size, context.width) + margins;
  };

  const width = style.get('flex-basis') === 'auto' ? outer('width') : outer('flex-basis');
  const min = outer('min-width') ?? (style.get('overflow') === 'auto' ? Math.min(contentWidth(item, 'min', true), outer('width') ?? Infinity) : 0);
  return {
    base: width ?? contentWidth(item, 'max'),
    grow: Number(style.get('flex-grow')) || 0,
    shrink: Number(style.get('flex-shrink')) || 0,
    min,
    max: outer('max-width') ?? Infinity,
    rigid: edges(style, context.width).left + edges(style, context.width).right + margins,
    natural: width === undefined,
  };
}

/** Rule for `justify-content`: the space to add before each item. `margin: auto` takes it first. */
function justify(value: string, free: number, items: WebBox[], reversed: boolean): number[] {
  const count = items.length;
  const autos = items.map(({style}) => [style.get('margin-left') === 'auto', style.get('margin-right') === 'auto'] as const);
  const shares = autos.flat().filter(Boolean).length;
  if (shares > 0) {
    const share = free / shares;
    return items.map((_, i) => Math.floor((autos[i]![0] ? share : 0) + (i > 0 && autos[i - 1]![1] ? share : 0)));
  }

  const fill = (first: number, between: number) => items.map((_, i) => Math.floor(i === 0 ? first : between));
  const atEnd = /^(flex-)?end$|^right$/.test(value) || (reversed && !/center|space|^left$|end/.test(value));
  if (value === 'center') return fill(free / 2, 0);
  if (value === 'space-between' && count > 1) return fill(0, free / (count - 1));
  if (value === 'space-around') return fill(free / count / 2, free / count);
  if (value === 'space-evenly') return fill(free / (count + 1), free / (count + 1));
  return fill(atEnd && !(reversed && /end/.test(value)) ? free : 0, 0);
}
