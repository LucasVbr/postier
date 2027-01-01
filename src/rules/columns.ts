import type {Block, Cell, Columns, Css, Gap, Valign} from '../mail.ts';
import {isBlock, type WebBox} from '../web.ts';
import type {Context} from './context.ts';
import {vary} from './context.ts';
import {toValign} from './box.ts';
import {layoutBlock} from './flow.ts';

/** An item and the width it got. Without `box`, the place stays empty. */
export type Placed = {
  box?: WebBox;
  width: number;
  /** Empty space before it, in pixels: a fixed gap, and what `justify-content` adds */
  before: number;
  free?: number;
  /** Its width depends on the space available, as with `flex: 1` or `1fr` */
  flexible?: boolean;
  /** The width comes from its text: it must not wrap if our estimate is a bit short */
  fits?: boolean;
  /** Its content touches the right side of its cell */
  toEnd?: boolean;
  /** `align-self`, or `align-items` of the container */
  align: string;
  /** `justify-self` in a grid */
  justify?: string;
};

/** Screens where the columns go one below another, with the space to keep between them */
export type Stacking = [query: string, gap: number][];

/** Writes a row of a flex container or a grid. What is left on the right becomes an empty cell. */
export function columns(items: Placed[], context: Context, stacking: Stacking, mixed?: boolean): Columns {
  const cells: (Cell | Gap)[] = [];
  const used = items.reduce((sum, {before, free = 0, width}) => sum + before + free + width, 0);

  // On a screen narrower than the mail, flexible cells shrink first. The others keep their size.
  mixed ??= used < context.width || items.some(({flexible}) => !flexible);
  const shrinks: [string, Css][] = mixed ? [[`(max-width: ${context.mail - 1}px)`, {width: 'auto'}]] : [];

  const addGap = (width: number, between: boolean, flexible = false) => {
    if (width <= 0) return;
    const changes = stacking.map(([query, gap]): [string, Css] => [
      query,
      between && gap > 0 ? {display: 'block', width: '100%', height: `${gap}px`} : {display: 'none'},
    ]);
    cells.push({kind: 'gap', width, className: context.responsive.className([...(flexible ? shrinks : []), ...changes])});
  };

  let seen = false;
  for (const item of items) {
    addGap(item.before, seen);
    addGap(item.free ?? 0, false, true);
    if (!item.box) {
      addGap(item.width, false);
      continue;
    }
    cells.push(cell(item, item.box, context, stacking, item.flexible ? shrinks : []));
    seen = true;
  }
  addGap(context.width - used, false, true);
  return {kind: 'columns', cells};
}

function cell({width, fits, align, justify, toEnd}: Placed, item: WebBox, context: Context, stacking: Stacking, shrinks: [string, Css][]): Cell {
  const stretch = /^(normal|stretch|auto)$/.test(align);
  const blocks = layoutBlock(item, {...context, width}, justify && !/^(normal|stretch|auto)$/.test(justify) ? {fit: true, align: justify} : {item: true});
  const children: Block[] = blocks.blocks;
  if (blocks.top > 0) children.unshift({kind: 'spacer', height: blocks.top});
  if (blocks.bottom > 0) children.push({kind: 'spacer', height: blocks.bottom});

  // Rule for `align-items: stretch`: the background goes on the cell, which is as tall as its row
  const [only] = children;
  let painted: Css = {};
  let paintClass = '';
  if (stretch && children.length === 1 && only?.kind === 'frame' && !only.width && !only.fit && only.height === undefined) {
    painted = only.paint;
    paintClass = only.paintClass;
    only.paint = {};
    only.paintClass = '';
  }

  const stacked: Css = {display: 'block', width: '100%', 'box-sizing': 'border-box', ...(toEnd ? {'text-align': 'left'} : {})};
  const hides = vary(item, context, (style): Css => (style.get('display') === 'none' ? {display: 'none'} : {}), []);
  const className = [context.responsive.className([...shrinks, ...stacking.map(([query]): [string, Css] => [query, stacked])]), paintClass, hides].filter(Boolean).join(' ');

  const nowrap = Boolean(fits) && width <= 280 && !item.children.some(isBlock);
  return {
    kind: 'cell',
    width,
    align: toEnd && nowrap && children.every(({kind}) => kind === 'text') ? 'right' : undefined,
    valign: toValign(align) satisfies Valign,
    paint: painted,
    nowrap,
    children,
    className,
  };
}
