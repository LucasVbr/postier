import type {Block} from '../mail.ts';
import {contentWidth} from '../measure.ts';
import type {Style} from '../style.ts';
import {isBlank, isHidden, type WebBox, type WebNode} from '../web.ts';
import {checkMargins, edges, outerWidth, type Sides} from './box.ts';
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

export const isRow = (style: Style) => /flex$/.test(style.get('display')) && !style.get('flex-direction').startsWith('column');

/** The screens where a row stops being one */
export function stackedScreens(container: WebBox, context: Context, isSideBySide: (style: Style) => boolean): Stacking {
  return container.variants.flatMap((style, i): Stacking => {
    if (isSideBySide(style) || style.get('display') === 'none') return [];
    return [[context.queries[i]!, /flex$|grid$/.test(style.get('display')) ? Math.round(style.px('row-gap')) : 0]];
  });
}

/**
 * Negative margins on a row: `.row` in Bootstrap, `.columns` in Bulma. They make the row wider than its parent, and hide
 * the space that the first and last columns have around them. Here the row keeps its width, and those columns lose that space.
 */
export const readPull = (style: Style, width: number): Sides => {
  const pull = (side: string) => (style.get(`margin-${side}`) === 'auto' ? 0 : Math.max(0, -Math.round(style.px(`margin-${side}`, width))));
  const left = pull('left');
  // Milligram writes `width: calc(100% + 2rem)` instead of a margin on the right
  const wider = style.get('width').includes('%') ? Math.round(style.px('width', width)) - width - left : 0;
  return {top: pull('top'), right: Math.max(pull('right'), isRow(style) ? wider : 0), bottom: pull('bottom'), left};
};

/** Takes the space from the padding of an item, or from its margin. Undefined if it does not have enough. */
function pullStyle(style: Style, pull: Sides, width: number): Style | undefined {
  const changes: Record<string, string> = {};
  for (const [side, size] of Object.entries(pull)) {
    if (size === 0) continue;
    const property = ['padding', 'margin'].map((name) => `${name}-${side}`).find((name) => style.get(name) !== 'auto' && Math.round(style.px(name, width)) >= size);
    if (!property) return undefined;
    changes[property] = `${Math.round(style.px(property, width)) - size}px`;
  }
  return style.with(changes);
}

export function layoutFlex(container: WebBox, context: Context, pull: Sides): Block[] {
  const items = findItems(container);
  if (items.length === 0) return [];
  return isRow(container.style) ? layoutRow(container, items, context, pull) : layoutColumn(container, items, context);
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
function layoutRow(container: WebBox, items: WebBox[], context: Context, pull: Sides): Block[] {
  const {style} = container;
  const reversed = style.get('flex-direction') === 'row-reverse';
  const width = context.width + pull.left + pull.right;
  const gap = Math.round(style.px('column-gap', width));
  const sizes = items.map((item) => readSize(item, item.style, width));
  const lines = splitLines(style, sizes, width);
  const stacking = stackedLines(container, items, lines, context, width);

  container.variants.forEach((variant, screen) => {
    const query = context.queries[screen]!;
    if (!isRow(variant) || variant.get('justify-content') === style.get('justify-content') || stacking.some(([other]) => other === query)) return;
    variant.report('warning', `"justify-content: ${variant.get('justify-content')}" is ignored: columns can't move on some screens only`, 'justify-content');
  });

  return lines.flatMap((line, n) => {
    const widths = shareWidth(width - gap * (line.length - 1), line.map((i) => sizes[i]!));
    const free = Math.max(0, width - gap * (line.length - 1) - widths.reduce((a, b) => a + b, 0));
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
        flexible: sizes[i]!.percent || Math.abs(widths[position]! - sizes[i]!.base) > 1,
        fits: sizes[i]!.natural && widths[position]! >= sizes[i]!.base - 1,
        align: own === 'auto' ? style.get('align-items') : own,
      };
    });

    // Text pushed to the right stays against the edge, even if its estimated width is a bit too large
    const end = placed.at(-1)!;
    if (end.fits && (spaces.some(Boolean) || /end$/.test(style.get('justify-content'))) && free - spaces.reduce((a, b) => a + b, 0) < line.length) end.toEnd = true;

    if (Object.values(pull).some(Boolean)) {
      const [first, last] = [placed[0]!, placed.at(-1)!];
      const rest = free - spaces.reduce((a, b) => a + b, 0);
      // What is already empty goes first
      const [left, right] = [Math.max(0, pull.left - first.free!), Math.max(0, pull.right - rest)];
      first.free! -= pull.left - left;

      placed.forEach((item, index) => {
        const i = order[index]!.i;
        const own: Sides = {top: n === 0 ? pull.top : 0, right: item === last ? right : 0, bottom: n === lines.length - 1 ? pull.bottom : 0, left: item === first ? left : 0};
        const box = item.box!;
        const pulled = pullStyle(box.style, own, width);
        if (!pulled) return checkMargins(style, context.width);

        item.width -= own.left + own.right;
        item.box = {
          ...box,
          style: pulled,
          variants: box.variants.map((variant, screen) => {
            const around = container.variants[screen]!;
            // Once stacked, every item touches both sides, and only the first one touches the top
            const sides = stacking.some(([query]) => query === context.queries[screen])
              ? {...readPull(around, width), ...(i > 0 ? {top: 0} : {}), ...(i < items.length - 1 ? {bottom: 0} : {})}
              : own;
            return pullStyle(variant, sides, width) ?? variant;
          }),
        };
      });
    }
    return [...spacer(n > 0 ? style.px('row-gap') : 0), columns(placed, context, stacking)];
  });
}

/** Rule for `flex-wrap`: a new line when the next item does not fit */
function splitLines(style: Style, sizes: Size[], width: number): number[][] {
  const gap = Math.round(style.px('column-gap', width));
  const lines: number[][] = [[]];
  let used = 0;
  sizes.forEach(({base, min, max}, i) => {
    const size = Math.min(Math.max(base, min), max);
    // Three columns of 33.33% make a little more than 100% once rounded
    if (style.get('flex-wrap') !== 'nowrap' && lines.at(-1)!.length > 0 && used + gap + size > width + 0.5) {
      lines.push([]);
      used = 0;
    }
    used += (lines.at(-1)!.length > 0 ? gap : 0) + size;
    lines.at(-1)!.push(i);
  });
  return lines;
}

/** The screens where the items of a row go below one another: another direction, or lines that wrap sooner */
function stackedLines(container: WebBox, items: WebBox[], lines: number[][], context: Context, width: number): Stacking {
  const stacking = stackedScreens(container, context, isRow);
  if (lines.every(({length}) => length === 1)) return stacking;
  const around = context.mail - width;
  const same = (others: number[][]) => others.join('|') === lines.join('|');

  container.variants.forEach((style, screen) => {
    const query = context.queries[screen]!;
    const available = Math.min(width, Number(/max-width: ([\d.]+)/.exec(query)?.[1] ?? Infinity) - around);
    if (!isRow(style) || stacking.some(([other]) => other === query)) return;
    const others = splitLines(style, items.map((item) => readSize(item, item.variants[screen]!, available)), available);
    if (same(others)) return;
    if (others.some(({length}) => length > 1)) {
      context.problems.add('warning', `on small screens, these columns go one below another: a mail can't keep ${Math.max(...others.map(({length}) => length))} of them side by side`, container.at);
    }
    stacking.push([query, Math.round(style.px('row-gap'))]);
  });

  // Without a media query: the widest screen where a line no longer fits
  for (let available = width - 1; available > 320 - around; available--) {
    if (same(splitLines(container.style, items.map((item) => readSize(item, item.style, available)), available))) continue;
    stacking.push([`(max-width: ${Math.ceil(available + around)}px)`, Math.round(container.style.px('row-gap'))]);
    break;
  }
  return stacking;
}

type Size = Item & {
  /** The width comes from the content */
  natural: boolean;
  /** The width follows the one of the row */
  percent: boolean;
};

/** Reads `flex`, `width` and their limits. Sizes include margins, padding and borders. */
function readSize(item: WebBox, style: Style, available: number): Size {
  const margin = (side: 'left' | 'right') => (style.get(`margin-${side}`) === 'auto' ? 0 : style.px(`margin-${side}`, available));
  const margins = margin('left') + margin('right');
  const outer = (property: string) => {
    const size = style.length(property, available);
    return size === undefined ? undefined : outerWidth(style, size, available) + margins;
  };

  const property = style.get('flex-basis') === 'auto' ? 'width' : 'flex-basis';
  const width = outer(property);
  const min = outer('min-width') ?? (style.get('overflow') === 'auto' ? Math.min(contentWidth(item, 'min', true), outer('width') ?? Infinity) : 0);
  const {left, right} = edges(style, available);
  return {
    base: width ?? contentWidth(item, 'max'),
    grow: Number(style.get('flex-grow')) || 0,
    shrink: Number(style.get('flex-shrink')) || 0,
    min,
    max: outer('max-width') ?? Infinity,
    rigid: left + right + margins,
    natural: width === undefined,
    percent: width !== undefined && style.get(property).includes('%'),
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
