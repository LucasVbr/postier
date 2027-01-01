import {describe, expect, test} from 'bun:test';
import {shareTracks, shareWidth, type Item} from '../src/rules/sizes.ts';
import {roundWidths, split, toColor, toPixels, writeSides} from '../src/values.ts';

const item = (item: Partial<Item>): Item => ({base: 0, grow: 0, shrink: 1, min: 0, max: Infinity, ...item});

describe('flex sizes', () => {
  test('flex-grow shares the free space', () => {
    expect(shareWidth(576, [item({grow: 1}), item({grow: 1})])).toEqual([288, 288]);
    expect(shareWidth(576, [item({grow: 1}), item({grow: 2})])).toEqual([192, 384]);
  });
  test('without flex-grow, items keep their size', () => {
    expect(shareWidth(600, [item({base: 100}), item({base: 50})])).toEqual([100, 50]);
  });
  test('flex-shrink removes more from the biggest items', () => {
    expect(shareWidth(600, [item({base: 600}), item({base: 200})])).toEqual([450, 150]);
    expect(shareWidth(600, [item({base: 500, shrink: 0}), item({base: 300})])).toEqual([500, 100]);
  });
  test('an item that hits a limit gives its share to the others', () => {
    expect(shareWidth(600, [item({grow: 1, max: 100}), item({grow: 1})])).toEqual([100, 500]);
    expect(shareWidth(600, [item({grow: 1, min: 400}), item({grow: 1})])).toEqual([400, 200]);
  });
  test('widths are whole pixels, and none is lost', () => {
    const widths = shareWidth(600, Array.from({length: 7}, () => item({grow: 1})));
    expect(widths.every(Number.isInteger)).toBe(true);
    expect(widths.reduce((a, b) => a + b)).toBe(600);
  });
});

describe('grid sizes', () => {
  const fr = (fr: number, min = 0) => ({min, fr, auto: false});
  const fixed = (min: number) => ({min, fr: 0, auto: false});
  const auto = {min: 0, fr: 0, auto: true};

  test('fixed columns first, then fr', () => expect(shareTracks(600, [fixed(100), fr(1), fr(1)], [0, 0, 0])).toEqual([100, 250, 250]));
  test('auto takes the size of its content', () => expect(shareTracks(600, [auto, fr(1)], [80, 0])).toEqual([80, 520]));
  test('auto columns fill the grid without fr', () => expect(shareTracks(600, [auto, auto], [100, 200])).toEqual([250, 350]));
  test('minmax() keeps a minimum', () => expect(shareTracks(600, [fr(1, 400), fr(1)], [0, 0])).toEqual([400, 200]));
});

describe('values', () => {
  const units = {em: 20, rem: 16, percent: 200};

  test.each([
    ['10px', 10], ['1.5em', 30], ['2rem', 32], ['50%', 100], ['12pt', 16], ['0', 0],
    ['calc(100% - 2 * 10px)', 180], ['calc((1rem + 4px) / 2)', 10], ['min(50%, 80px)', 80], ['max(1px, 2px, 3px)', 3], ['clamp(10px, 50%, 40px)', 40],
  ])('%s is %d pixels', (value, pixels) => expect(toPixels(value, units)).toBe(pixels));
  test.each(['50vw', 'auto', 'calc(1px +)', 'red'])('%s has no size', (value) => expect(toPixels(value, units)).toBeUndefined());

  test.each([
    ['#abc', '#aabbcc'], ['rgb(255 0 0)', '#ff0000'], ['rgba(0, 0, 0, 0.5)', '#808080'], ['rgb(0 0 0 / 50%)', '#808080'],
    ['#00000080', '#7f7f7f'], ['hsl(120, 100%, 25%)', '#008000'], ['oklch(0.628 0.2577 29.23)', '#ff0000'], ['tomato', 'tomato'],
  ])('%s becomes %s', (value, color) => expect(toColor(value)).toBe(color));
  test('a transparent color is blended with the one behind', () => expect(toColor('rgb(255 255 255 / 50%)', '#000000')).toBe('#808080'));

  test('split() respects parentheses and quotes', () => expect(split('1px calc(1px + 2px) "a b"')).toEqual(['1px', 'calc(1px + 2px)', '"a b"']));
  test('roundWidths() keeps the sum', () => expect(roundWidths([33.3, 33.3, 33.4])).toEqual([33, 33, 34]));
  test('writeSides() uses the short form', () => {
    expect(writeSides([8, 8, 8, 8])).toBe('8px');
    expect(writeSides([8, 12, 8, 12])).toBe('8px 12px');
    expect(writeSides([1, 2, 3, 0])).toBe('1px 2px 3px 0');
  });
});
