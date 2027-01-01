import {roundWidths} from '../values.ts';

export type Item = {
  base: number;
  grow: number;
  shrink: number;
  min: number;
  max: number;
  /** Part of the base that can't shrink: padding, borders and margins */
  rigid?: number;
};

/**
 * Rule for `flex-grow`, `flex-shrink` and `flex-basis`: shares a width between items, in whole pixels.
 * This is the algorithm of browsers: an item that hits its limit is frozen, and the others share again.
 */
export function shareWidth(total: number, items: Item[]): number[] {
  const sizes = items.map(({base}) => base);
  const frozen = new Set<number>();
  const grows = items.reduce((sum, {base, min, max}) => sum + Math.min(Math.max(base, min), max), 0) < total;

  for (let i = 0; i < items.length; i++) if ((grows ? items[i]!.grow : items[i]!.shrink) === 0) freeze(i, items[i]!.base);

  function freeze(i: number, size: number) {
    sizes[i] = Math.min(Math.max(size, items[i]!.min), items[i]!.max);
    frozen.add(i);
  }

  while (frozen.size < items.length) {
    const open = items.map((_, i) => i).filter((i) => !frozen.has(i));
    const used = items.reduce((sum, {base}, i) => sum + (frozen.has(i) ? sizes[i]! : base), 0);
    const weight = (i: number) => (grows ? items[i]!.grow : items[i]!.shrink * (items[i]!.base - (items[i]!.rigid ?? 0)));
    const weights = open.reduce((sum, i) => sum + weight(i), 0);
    const free = (total - used) * (grows ? Math.min(1, weights) : 1);

    const wanted = open.map((i) => items[i]!.base + (weights > 0 ? (free * weight(i)) / weights : 0));
    const fixes = open.map((i, n) => Math.min(Math.max(wanted[n]!, items[i]!.min), items[i]!.max) - wanted[n]!);
    const violation = fixes.reduce((a, b) => a + b, 0);

    open.forEach((i, n) => {
      const fix = fixes[n]!;
      if (Math.abs(violation) < 0.01 || (violation > 0 ? fix > 0 : fix < 0)) freeze(i, wanted[n]!);
    });
  }
  return roundWidths(sizes);
}

/** A column of `grid-template-columns` */
export type Track = {min: number; fr: number; auto: boolean};

/** Rule for `grid-template-columns`: fixed columns first, then `auto` ones, then `fr` ones share what is left */
export function shareTracks(total: number, tracks: Track[], content: number[]): number[] {
  const sizes = tracks.map((track, i) => (track.auto ? content[i]! : track.fr > 0 ? 0 : track.min));
  const taken = sizes.reduce((a, b) => a + b, 0);
  const flexible = tracks.map((track, i) => ({...track, i})).filter(({fr}) => fr > 0);

  if (flexible.length > 0) {
    const shared = shareWidth(Math.max(0, total - taken), flexible.map(({fr, min}) => ({base: 0, grow: fr, shrink: 0, min, max: Infinity})));
    flexible.forEach(({i}, n) => (sizes[i] = shared[n]!));
  } else {
    const autos = tracks.filter(({auto}) => auto).length;
    if (autos > 0) tracks.forEach((track, i) => track.auto && (sizes[i]! += (total - taken) / autos));
  }
  return roundWidths(sizes);
}
