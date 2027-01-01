import type {Block} from '../mail.ts';
import {contentWidth} from '../measure.ts';
import type {Style} from '../style.ts';
import {call, split, toPixels} from '../values.ts';
import type {WebBox} from '../web.ts';
import {columns, type Placed} from './columns.ts';
import type {Context} from './context.ts';
import {findItems, stackedScreens} from './flex.ts';
import {layoutBlock, spacer} from './flow.ts';
import {shareTracks, type Track} from './sizes.ts';

/** Reads `grid-template-columns`, for a given width. `items` is the number of columns that can be filled. */
export function readTracks(style: Style, width: number, items = Infinity): Track[] {
  const gap = style.px('column-gap', width);
  const value = style.get('grid-template-columns');
  // `grid-auto-flow: column` puts everything on one row, and adds the columns that are missing
  if (style.get('grid-auto-flow') === 'column' && Number.isFinite(items)) {
    const tracks = value === 'none' ? [] : readTracks(style.with({'grid-auto-flow': 'row'}), width, items);
    return [...tracks, ...Array.from({length: Math.max(0, items - tracks.length)}, () => ({min: 0, fr: 0, auto: true}))];
  }
  if (value === 'none') return [{min: 0, fr: 1, auto: false}];

  const pixels = (text: string) => toPixels(text, {...style.units, percent: width});
  const fail = (text: string): Track => {
    style.report('error', `"${text}" is not supported in grid-template-columns`, 'grid-template-columns');
    return {min: 0, fr: 1, auto: false};
  };

  const read = (text: string): Track[] => {
    const fn = call(text);
    if (/^[.\d]+fr$/.test(text)) return [{min: 0, fr: parseFloat(text), auto: false}];
    if (/^(auto|(min|max)-content)$/.test(text)) return [{min: 0, fr: 0, auto: true}];

    if (fn?.name === 'repeat') {
      const [count = '1', ...rest] = split(fn.args, ',');
      const pattern = split(rest.join(', ')).flatMap(read);
      if (!/^auto-fi[lt]$/.test(count)) return Array.from({length: Number(count) || 1}, () => pattern).flat();
      const size = pattern.reduce((sum, {min}) => sum + min, 0);
      const fitting = size === 0 ? Infinity : Math.max(1, Math.floor((width + gap) / (size + gap * pattern.length)));
      // `auto-fit` removes the columns that stay empty
      const times = Math.min(fitting, count === 'auto-fit' || size === 0 ? Math.max(1, Math.ceil(items / pattern.length)) : Infinity);
      if (!Number.isFinite(times)) return [fail(text)];
      return Array.from({length: times}, () => pattern).flat();
    }
    if (fn?.name === 'minmax') {
      const [low = '0', high = '1fr'] = split(fn.args, ',');
      const min = low === 'auto' || low.endsWith('-content') ? 0 : pixels(low);
      if (min === undefined) return [fail(text)];
      if (/fr$/.test(high)) return [{min, fr: parseFloat(high), auto: false}];
      const max = high === 'auto' ? undefined : pixels(high);
      return [max === undefined ? {min, fr: 0, auto: true} : {min: max, fr: 0, auto: false}];
    }
    if (/^\[.*\]$/.test(text)) return [];
    const size = pixels(text);
    return [size === undefined ? fail(text) : {min: size, fr: 0, auto: false}];
  };
  return split(value).flatMap(read);
}


/** Reads `grid-column`: where the item starts (from 0, or undefined), and how many columns it takes */
function readPlace({style}: WebBox, count: number): {start?: number; span: number} {
  const line = (value: string) => {
    if (!/^-?\d+$/.test(value)) return undefined;
    const number = Number(value);
    return number < 0 ? count + 1 + number : number - 1;
  };
  const [first, last] = [style.get('grid-column-start'), style.get('grid-column-end')];
  const span = Number(/span (\d+)/.exec(`${first} ${last}`)?.[1] ?? 1);
  let start = line(first);
  const end = line(last);
  if (start === undefined && end !== undefined) start = Math.max(0, end - span);
  const size = start !== undefined && end !== undefined ? Math.max(1, end - start) : span;
  return {start: start === undefined ? undefined : Math.min(start, count - 1), span: Math.min(size, count - (start ?? 0))};
}

/** Rule for `display: grid`: each row of the grid becomes a row of cells */
export function layoutGrid(container: WebBox, context: Context): Block[] {
  const {style} = container;
  const items = findItems(container);
  const gap = Math.round(style.px('column-gap', context.width));
  const filled = items.reduce((sum, item) => sum + readPlace(item, Infinity).span, 0);
  const tracks = readTracks(style, context.width, filled);
  const count = tracks.length;

  // Places the items one after another, as the browser does
  const rows: {item: WebBox; start: number; span: number}[][] = [];
  let column = 0;
  for (const item of items) {
    const place = readPlace(item, count);
    const start = place.start ?? (column + place.span > count ? 0 : column);
    if (rows.length === 0 || start < column || (place.start === undefined && column + place.span > count)) rows.push([]);
    rows.at(-1)!.push({item, start, span: place.span});
    column = start + place.span;
  }

  const content = tracks.map((_, i) =>
    Math.max(0, ...rows.flat().filter(({start, span}) => start === i && span === 1).map(({item}) => contentWidth(item, 'max'))),
  );
  const widths = shareTracks(context.width - gap * (count - 1), tracks, content);

  const stacking = stackedScreens(container, context, (variant) => {
    if (!/grid$/.test(variant.get('display'))) return false;
    const columns = readTracks(variant, context.width, filled).length;
    if (columns > 1 && columns < count && !/auto-fi[lt]/.test(variant.get('grid-template-columns'))) {
      context.problems.add('warning', `on small screens, this grid goes on one column: a mail can't change ${count} columns to ${columns}`, container.at);
      return false;
    }
    return columns > 1;
  });
  if (/auto-fi[lt]/.test(style.get('grid-template-columns')) && count > 1) {
    const needed = tracks.reduce((sum, {min}) => sum + min, 0) + gap * (count - 1) + context.mail - context.width;
    stacking.push([`(max-width: ${Math.min(Math.ceil(needed), context.mail)}px)`, Math.round(style.px('row-gap'))]);
  }

  return rows.flatMap((row, n) => {
    let position = 0;
    const offset = (track: number) => widths.slice(0, track).reduce((a, b) => a + b, 0) + gap * track;
    const placed = row.map(({item, start, span}): Placed => {
      const before = offset(start) - position;
      const width = offset(start + span) - offset(start) - gap;
      position = offset(start) + width;
      const [align, justify] = [item.style.get('align-self'), item.style.get('justify-self')];
      return {
        box: item,
        width,
        before,
        flexible: tracks.slice(start, start + span).some(({fr}) => fr > 0),
        align: align === 'auto' ? style.get('align-items') : align,
        justify: justify === 'auto' ? style.get('justify-items') : justify,
      };
    });

    const space = spacer(n > 0 ? style.px('row-gap') : 0);
    // A single column needs no cells
    if (count === 1) {
      const justify = placed[0]!.justify!;
      const flow = layoutBlock(placed[0]!.box!, context, /^(normal|stretch)$/.test(justify) ? {} : {fit: true, align: justify});
      return [...space, ...spacer(flow.top), ...flow.blocks, ...spacer(flow.bottom)];
    }
    return [...space, columns(placed, context, stacking, tracks.some(({fr}) => fr === 0))];
  });
}
