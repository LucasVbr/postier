import {describe, expect, test} from 'bun:test';
import {PostierError, translate, type Problem} from '../src/index.ts';

/** What is inside the 600px table */
function content(html: string, options = {}) {
  const mail = translate(html, options);
  return mail.slice(mail.indexOf('<td align="left">') + 17, mail.lastIndexOf('<!--[if mso]></td>')).replace(/\s*\n\s*/g, '');
}
const widths = (html: string) => [...content(html).matchAll(/<td width="(\d+)"/g)].map((match) => Number(match[1]));
function errors(html: string, options = {}) {
  try {
    translate(html, options);
  } catch (error) {
    if (error instanceof PostierError) return error.problems.map(({line, message}) => `${line}: ${message}`);
    throw error;
  }
  return [];
}
function warnings(html: string) {
  const found: Problem[] = [];
  translate(html, {onWarning: (problem) => found.push(problem)});
  return found.map(({message}) => message);
}

describe('layout', () => {
  test('a row becomes cells, and a gap an empty cell', () => {
    expect(widths('<div style="display:flex;gap:24px"><p style="flex:1">a</p><p style="flex:1">b</p></div>')).toEqual([288, 24, 288]);
  });
  test('justify-content adds empty cells', () => {
    const row = (justify: string) => widths(`<div style="display:flex;justify-content:${justify}"><p style="width:100px">a</p><p style="width:100px">b</p></div>`);
    expect(row('flex-start')).toEqual([100, 100, 400]);
    expect(row('center')).toEqual([200, 100, 100, 200]);
    expect(row('flex-end')).toEqual([400, 100, 100]);
    expect(row('space-between')).toEqual([100, 400, 100]);
  });
  test('margin-left: auto pushes an item to the right', () => {
    expect(widths('<div style="display:flex"><p style="width:100px">a</p><p style="width:100px;margin-left:auto">b</p></div>')).toEqual([100, 400, 100]);
  });
  test('row-reverse and order change the order', () => {
    const order = (html: string) => content(html).replace(/<[^>]*>|&nbsp;/g, '');
    expect(order('<div style="display:flex;flex-direction:row-reverse"><p>a</p><p>b</p></div>')).toBe('ba');
    expect(order('<div style="display:flex"><p style="order:2">a</p><p>b</p></div>')).toBe('ba');
  });
  test('the grid places items on rows, with their span', () => {
    expect(widths('<div style="display:grid;grid-template-columns:repeat(3,1fr)"><p>a</p><p style="grid-column:span 2">b</p><p>c</p></div>')).toEqual([200, 400, 200, 400]);
    expect(widths('<div style="display:grid;grid-template-columns:repeat(3,1fr)"><p style="grid-column:1/-1">a</p></div>')).toEqual([600]);
  });
  test('the negative margins of a row come off its first and last columns', () => {
    const html = content('<style>.row { display: flex; margin: 0 -12px } .col { box-sizing: border-box; width: 50%; padding: 0 12px }</style><div class="row"><div class="col">a</div><div class="col">b</div></div>');
    expect(html.match(/<td width="\d+"/g)).toEqual(['<td width="300"', '<td width="300"']);
    expect(html).toContain('padding:0 12px 0 0');
    expect(html).toContain('padding:0 0 0 12px');
  });
  test('a header with negative margins touches the edges of its card', () => {
    const html = content('<div style="padding:16px;background:#eee"><div style="margin:-16px -16px 8px;padding:4px 16px;background:#ccc">a</div><p style="margin:0">b</p></div>');
    expect(html).toContain('background-color:#cccccc;padding:4px 16px');
    expect(html).toContain('padding:0 16px');
  });
  test('touching margins merge, but not inside flex', () => {
    const heights = (html: string) => [...content(html).matchAll(/height="(\d+)"/g)].map((match) => Number(match[1]));
    const items = '<p style="margin:0 0 20px">a</p><p style="margin:30px 0 0">b</p>';
    expect(heights(items)).toEqual([30]);
    expect(heights(`<div style="display:flex;flex-direction:column">${items}</div>`)).toEqual([20, 30]);
  });
  test('box-sizing decides what width means', () => {
    const box = (sizing: string) => /max-width:(\d+)px/.exec(content(`<div style="width:200px;padding:0 50px;box-sizing:${sizing}">a</div>`))?.[1];
    expect(box('content-box')).toBe('300');
    expect(box('border-box')).toBe('200');
  });
  test('width sets the size of the mail', () => {
    expect(translate('<p>a', {width: 480})).toContain('max-width:480px');
  });
});

describe('cascade', () => {
  const color = (html: string, css?: string) => /<p(?: class="[^"]*")? style="[^"]*;color:([^;"]+)/.exec(content(html, {css}))?.[1];

  test('the css option comes before the page', () => {
    expect(color('<p>a', 'p { color: red }')).toBe('red');
    expect(color('<style>p { color: blue }</style><p>a', 'p { color: red }')).toBe('blue');
  });
  test('specificity, style attribute, then !important', () => {
    expect(color('<style>#x { color: red } .y { color: blue } p { color: green }</style><p id="x" class="y">a')).toBe('red');
    expect(color('<style>#x { color: red }</style><p id="x" style="color:blue">a')).toBe('blue');
    expect(color('<style>p { color: red !important }</style><p style="color:blue">a')).toBe('red');
    expect(color('<style>p { color: red } :where(#x) { color: blue }</style><p id="x">a')).toBe('red');
  });
  test('inheritance and variables', () => {
    expect(color('<div style="color:red"><p>a</p></div>')).toBe('red');
    expect(color('<style>:root { --a: var(--b, blue) } p { color: var(--a) }</style><p>a')).toBe('blue');
    expect(color('<style>div { --a: red } p { color: var(--a) }</style><div><p>a</p></div>')).toBe('red');
  });
  test('monospace text is smaller, unless the page sets a size', () => {
    expect(content('<p>a <code>b</code></p>')).toContain('font-size:13px');
    expect(content('<p style="font-size:16px">a <code>b</code></p>')).not.toContain('font-size:13px');
  });
  test('variables: fallbacks, empty ones, @property, and the element that declares them', () => {
    const color = (css: string) => /color:(#\w+|\w+)/.exec(content(`<style>${css}</style><div class="a"><p class="b">a`).split('<p')[1]!)![1];
    expect(color(':root { --x: initial } p { color: var(--x, #111111) }')).toBe('#111111');
    expect(color(':root { --x: ; color: #222222 } p { color: var(--x) }')).toBe('#222222');
    expect(color(':root { --b: #333333; --x: var(--b) } .a { --b: #ff0000 } p { color: var(--x) }')).toBe('#333333');
    expect(color('@property --x { syntax: "*"; inherits: false; initial-value: #444444 } .a { --x: #ff0000 } p { color: var(--x) }')).toBe('#444444');
  });
  test('what modern browsers ignore is ignored', () => {
    expect(content('<style>:root, :host { --x: #111111 } p:-moz-focusring { color: red } p { display: flex; display: -ms-flexbox; color: var(--x) }</style><p>a')).toContain('#111111');
    expect(content('<style>@supports (-moz-appearance: none) { p { color: red } } @supports not (display: grid) { p { color: red } } @page { margin: 0 }</style><p>a')).toContain('#000000');
    expect(errors('<style>@media (orientation: landscape) { .no { color: red } }</style><p>a')).toEqual([]);
  });
  test('color-mix()', () => {
    expect(content('<p style="color:color-mix(in srgb, #ff0000, #0000ff)">a')).toContain('color:#800080');
    expect(content('<p style="color:color-mix(in oklab, black 50%, transparent)">a')).toContain('color:#808080');
  });
  test('layers', () => {
    expect(color('<style>@layer a { #x { color: red } } @layer b { p { color: blue } }</style><p id="x">a')).toBe('blue');
    expect(color('<style>@layer b, a; @layer a { p { color: red } } @layer b { p { color: blue } }</style><p>a')).toBe('red');
    expect(color('<style>p { color: green } @layer a { #x { color: red } }</style><p id="x">a')).toBe('green');
    expect(color('<style>@layer a { p { color: red !important } } p { color: blue !important }</style><p>a')).toBe('red');
    expect(color('<style>@layer a { @layer in { p { color: red } } p { color: blue } }</style><p>a')).toBe('blue');
  });
  test('light-dark() follows color-scheme', () => {
    expect(color('<style>:root { color-scheme: light dark; --c: light-dark(red, blue) } p { color: var(--c) }</style><p>a')).toBe('red');
    expect(color('<style>:root { color-scheme: dark } p { color: light-dark(red, blue) }</style><p>a')).toBe('blue');
  });
  test('conditions that no mail can meet', () => {
    expect(color('<style>p { color: red } @media (forced-colors: active) { p { color: blue } }</style><p>a')).toBe('red');
    expect(color('<style>p { color: red } @supports (display: grid) { p { color: blue } } @supports not (display: grid) { p { color: green } }</style><p>a')).toBe('blue');
  });
  test('nested rules', () => {
    expect(color('<style>div { p { color: red } &.x p { color: blue } }</style><div class="x"><p>a</p></div>')).toBe('blue');
    expect(color('<style>div { color: red; /* { */ > p, h1 { color: blue } }</style><div><p>a</p></div>')).toBe('blue');
    expect(color('<style>div { section { p { color: blue } } }</style><div><section><p>a</p></section></div>')).toBe('blue');
    expect(color('<style>div { @media (min-width: 500px) { p { color: blue } } }</style><div><p>a</p></div>')).toBe('blue');
  });
});

describe('other screens', () => {
  const media = (html: string) => /<style>\s*(@media[\s\S]*?)<\/style>/.exec(translate(html))?.[1]?.replace(/\s+/g, ' ') ?? '';
  const row = '<div class="r"><p class="c">a</p><p class="c">b</p></div>';

  test('flex-direction: column in a media query stacks the cells', () => {
    const css = media(`<style>.r { display: flex } .c { flex: 1 } @media (max-width: 480px) { .r { flex-direction: column } }</style>${row}`);
    expect(css).toContain('@media (max-width: 480px)');
    expect(css).toContain('display:block!important;width:100%!important');
  });
  test('mobile first pages work too', () => {
    expect(media(`<style>.c { flex: 1 } @media (min-width: 481px) { .r { display: flex } }</style>${row}`)).toContain('@media (max-width: 480px)');
  });
  test('flex-wrap stacks when items no longer fit', () => {
    expect(media(`<style>.r { display: flex; flex-wrap: wrap } .c { flex: 1 1 250px }</style>${row}`)).toContain('@media (max-width: 499px)');
  });
  test('flex-wrap stacks too when it already needs several lines', () => {
    const html = '<div style="display:flex;flex-wrap:wrap;gap:16px"><p style="width:250px">a</p><p style="width:250px">b</p><p style="width:250px">c</p></div>';
    expect(media(html)).toContain('(max-width: 515px)');
  });
  test('columns in percent only stack where a media query says so', () => {
    const grid = (css: string) => media(`<style>.r { display: flex; flex-wrap: wrap } .c { flex: none; width: 50% } ${css}</style>${row}`);
    expect(grid('')).not.toContain('display:block');
    expect(grid('@media (max-width: 480px) { .c { width: 100% } }')).toContain('(max-width: 480px) { .p1{display:block');
  });
  test('text and colors', () => {
    const css = media('<style>@media (max-width: 400px) { p { font-size: 20px } } @media (prefers-color-scheme: dark) { p { color: white } }</style><p>a');
    expect(css).toContain('font-size:20px!important');
    expect(css).toContain('@media (prefers-color-scheme: dark) { .p1{color:white!important} }');
  });
  test('light-dark() gives a dark mode', () => {
    expect(media('<style>:root { color-scheme: light dark } p { color: light-dark(#000, #fff) }</style><p>a')).toContain('dark) { .p1{color:#ffffff!important} }');
  });
  test('a page without media query has no useless style', () => expect(media('<p>a</p>')).toBe(''));
});

describe('content', () => {
  test('a link with a background becomes a button that Outlook can draw', () => {
    const html = content('<a href="https://a.fr" style="display:inline-block;padding:10px 20px;background:#000;color:#fff">Go</a>');
    expect(html).toContain('bgcolor="#000000"');
    expect(html).toContain('mso-padding-alt:10px 20px');
  });
  test('the height of a button becomes padding', () => {
    const html = content('<a href="https://a.fr" style="display:inline-flex;align-items:center;box-sizing:border-box;min-height:40px;padding:0 16px;line-height:20px;background:#000">Go</a>');
    expect(html).toContain('padding:10px 16px');
  });
  test('white-space and text-shadow stay on the text', () => {
    expect(content('<p style="white-space:nowrap">a b</p>')).toContain('white-space:nowrap');
    expect(content('<p>a <span style="white-space:nowrap">b c</span></p>')).toContain('<span style="white-space:nowrap">b c</span>');
    expect(content('<p>a <span style="margin:4px 8px">b</span></p>')).toContain('<span style="margin:0 8px">b</span>');
    expect(content('<p style="text-shadow:0 1px 2px #000">a</p>')).toContain('text-shadow:0 1px 2px #000');
  });
  test('inherited link color, and bold inside light text', () => {
    expect(content('<style>p { color: #123456 } a { color: inherit }</style><p><a href="https://a.fr">a</a>')).toContain('<a href="https://a.fr" style="color:#123456');
    expect(content('<p style="font-weight:300">a <strong>b</strong></p>')).toContain('<strong style="font-weight:bold">');
  });
  test('inherited borders and bullets', () => {
    expect(content('<table><tr style="border-color:#dddddd"><td style="border:inherit;border-bottom-width:1px;border-style:solid;border-width:0 0 1px;border-color:inherit">a</table>')).toContain('border-bottom:1px solid #dddddd');
    expect(content('<ul><li style="list-style:square">a</ul>')).toMatch(/<li style="[^"]*list-style-type:square/);
  });
  test('a <th> is centered, unless the table says something else', () => {
    expect(content('<table><tr><th>a</table>')).toContain('text-align:center');
    expect(content('<table style="text-align:left"><tr><th>a</table>')).not.toContain('text-align:center');
  });
  test('a table of data keeps the space between its cells', () => {
    expect(content('<table><tr><td>a</table>')).toContain('cellspacing="2"');
    expect(content('<table style="border-collapse:collapse"><tr><td>a</table>')).toContain('cellspacing="0"');
  });
  test('a link around blocks is repeated on each text', () => {
    const html = content('<a href="https://a.fr" style="display:block"><h2>a</h2><p>b</p></a>');
    expect(html.match(/<a href="https:\/\/a.fr"/g)).toHaveLength(2);
  });
  test('a hidden first element is the preview of the mail', () => {
    expect(translate('<div style="display:none">Bientôt</div><p>a')).toContain('mso-hide:all">Bientôt</div>');
  });
  test('special characters stay escaped, and {{variables}} stay whole', () => {
    expect(content('<p>1 &lt; 2 &amp; {{name}}</p>')).toContain('1 &lt; 2 &amp; {{name}}');
    expect(content('<a href="https://a.fr/?a=1&amp;b=&quot;">x</a>')).toContain('href="https://a.fr/?a=1&amp;b=&quot;"');
  });
});

describe('problems', () => {
  test('every error is listed, with its line', () => {
    expect(errors('<style>\n.a { position: absolute }\n.b { float: left }\n</style>\n<p class="a">a</p>\n<p class="b">b</p>\n<video></video>')).toEqual([
      '2: "position: absolute" is impossible in a mail: use flex or grid',
      '3: "float: left" is not supported: use flex',
      '7: <video> does not work in a mail: use an image that links to the video',
    ]);
  });
  test.each([
    ['<p style="width:50vw">a', 'cannot be converted'],
    ['<p style="color:lab(50% 0 0)">a', 'not a color'],
    ['<p style="margin-top:-1px">a', 'negative'],
    ['<p style="direction:rtl">a', 'left to right'],
    ['<div style="display:grid;grid-auto-flow:dense"><p>a</p></div>', 'not supported'],
    ['<html dir="rtl"><p>a', 'left to right'],
    ['<div style="display:grid;grid-template-areas:\'a\'"><p>a</p></div>', 'grid-column'],
    ['<img src="https://a.fr/a.png" alt="">', 'needs a width'],
    ['<link rel="stylesheet" href="a.css">', 'translateFile'],
    ['<style>@import "a.css"; p { color: red }</style><p>a', '@import'],
    ['<style>@media (orientation: landscape) { p { color: red } }</style><p>a', 'not supported'],
  ])('%s is an error', (html, message) => expect(errors(html).join()).toContain(message));

  test('unused rules are not a problem', () => expect(errors('<style>.unused { position: fixed }</style><p>a')).toEqual([]));
  test('lost details are warnings', () => {
    expect(warnings('<style>p { transition: all 1s } a:hover { color: red }</style><p><a href="https://a.fr">a</a>').join()).toContain('"a:hover" is ignored');
    expect(warnings('<style>a:hover { color: red }</style><p>no link')).toEqual([]);
    expect(warnings('<p style="color:var(--x)">a').join()).toContain('does not exist');
    expect(warnings('<img src="a.png" width="10" alt="">').join()).toContain('full address');
    expect(warnings(`<p>${'long '.repeat(25_000)}</p>`).join()).toContain('102 KB');
  });
});
