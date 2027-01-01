import type {Css, Text} from '../mail.ts';
import type {Style} from '../style.ts';
import {writeSides} from '../values.ts';
import {isHidden, type WebBox, type WebNode} from '../web.ts';
import {checkMargins, color, padding, paint, shadow} from './box.ts';
import {vary, type Context} from './context.ts';
import {attributes, css, escape, escapeAttribute} from './html.ts';

const align = (style: Style) => ({start: 'left', end: 'right'})[style.get('text-align')] ?? style.get('text-align');

/** Everything about the letters. Each text repeats it: tables don't inherit in every client. */
export function textCss(style: Style, behind: string): Css {
  const height = style.get('line-height');
  const lines = height === 'normal' ? undefined : /^[.\d]+$/.test(height) ? Number(height) * style.fontSize : style.px('line-height');
  return {
    'font-family': style.get('font-family').replaceAll('"', "'").replace(/\s+/g, ' '),
    'font-size': `${round(style.fontSize)}px`,
    'line-height': lines === undefined ? 'normal' : `${round(lines)}px`,
    'font-weight': style.get('font-weight'),
    'font-style': style.get('font-style'),
    color: color(style, 'color', behind),
    'text-align': align(style),
    'letter-spacing': style.get('letter-spacing') === 'normal' ? 'normal' : `${round(style.px('letter-spacing'))}px`,
    'text-transform': style.get('text-transform'),
    'text-decoration': style.get('text-decoration'),
    'text-shadow': shadow(style, 'text-shadow'),
    // The spaces and line breaks of `pre` are written in the text itself
    'white-space': style.get('white-space') === 'nowrap' ? 'nowrap' : 'normal',
    'overflow-wrap': style.has('overflow-wrap') ? style.get('overflow-wrap') : 'normal',
    // The old name of `overflow-wrap: anywhere`, known by more clients
    'word-break': style.has('word-break') ? style.get('word-break') : style.get('overflow-wrap') === 'anywhere' ? 'break-word' : 'normal',
  };
}
const round = (value: number) => Math.round(value * 100) / 100;

const DEFAULTS: Css = {
  'line-height': 'normal', 'font-style': 'normal', 'text-align': 'left', 'letter-spacing': 'normal', 'text-transform': 'none', 'text-decoration': 'none',
  'text-shadow': 'none', 'white-space': 'normal', 'overflow-wrap': 'normal', 'word-break': 'normal',
};

/** Without the values that are already the default */
function useful(values: Css, tag: string): Css {
  const entries = Object.entries(values).filter(([property, value]) => {
    if (property === 'font-weight') return !/^(normal|400)$/.test(value) || /^(h\d|th|b|strong)$/.test(tag);
    return DEFAULTS[property] !== value;
  });
  // Without this, old Outlook only reads the line height as a minimum
  return Object.fromEntries(entries.flatMap((entry) => (entry[0] === 'line-height' ? [entry, ['mso-line-height-rule', 'exactly']] : [entry])));
}

/** A run of text and inline elements, such as the content of a <p> */
export function textBlock(nodes: WebNode[], owner: WebBox, context: Context): Text {
  const pre = owner.style.get('white-space').startsWith('pre');
  let html = inlineHtml(nodes, owner.style, context, pre);
  if (!pre) html = html.trim();
  if (context.link) html = linkAround(html, owner, context);

  return {
    kind: 'text',
    tag: /^(p|h[1-6])$/.test(owner.tag) ? owner.tag : 'div',
    css: {margin: '0', ...useful(textCss(owner.style, context.behind), owner.tag)},
    html,
    className: vary(owner, context, (style) => textCss(style, context.behind)),
  };
}

function linkAround(html: string, owner: WebBox, {link, behind}: Context): string {
  const style = {color: color(owner.style, 'color', behind), 'text-decoration': link!.style.get('text-decoration')};
  return `<a${attributes(link!)}${css(style)}>${html}</a>`;
}

/** Inline elements keep their tag, and only carry what differs from the text around */
export function inlineHtml(nodes: WebNode[], around: Style, context: Context, pre = false): string {
  return nodes
    .map((node) => {
      if (isHidden(node)) return '';
      if (node.kind === 'text') {
        return pre
          ? escape(node.text.replace(/^\n/, '')).replaceAll('\n', '<br>').replaceAll('  ', '&nbsp; ')
          : escape(node.text.replace(/[\t\n\r ]+/g, ' '));
      }
      if (node.tag === 'br') return '<br>';
      if (node.tag === 'img') return inlineImage(node, context);

      const {tag, style} = node;
      const outside = textCss(around, context.behind);
      const inside = textCss(style, context.behind);
      const own: Css = {};
      for (const [property, value] of Object.entries(inside)) {
        if (property === 'text-align') continue;
        if (property === 'text-decoration' ? value !== 'none' || tag === 'a' : value !== outside[property]) own[property] = value;
      }
      // Clients have their own idea of the color of links
      if (tag === 'a') own.color = inside.color!;
      if (style.get('vertical-align') !== 'baseline') own['vertical-align'] = style.get('vertical-align');
      Object.assign(own, paint(style, context.behind));
      const spaces = padding(style);
      if (spaces.some(Boolean)) own.padding = writeSides(spaces);
      // On the web too, a plain inline element only has margins on its sides
      checkMargins(style, context.width, ['left', 'right']);
      const margins = (['top', 'right', 'bottom', 'left'] as const).map((side, i) =>
        style.get(`margin-${side}`) === 'auto' || (i % 2 === 0 && style.get('display') === 'inline') ? 0 : Math.round(style.px(`margin-${side}`, context.width)));
      if (margins.some(Boolean)) own.margin = writeSides(margins);
      if (style.get('display') !== 'inline') own.display = style.get('display').replace(/inline-.*/, 'inline-block');

      const inner = inlineHtml(node.children, style, context, pre);
      const className = vary(node, context, (variant) => ({...textCss(variant, context.behind), ...(variant.get('display') === 'none' ? {display: 'none'} : {})}));
      const plain = /^(span|font|center|label|div)$/.test(tag);
      if (plain && !className && Object.keys(own).length === 0) return inner;
      const name = /^(a|b|strong|i|em|u|s|del|ins|small|sub|sup|code|kbd|samp|mark|abbr|cite|q|time|span)$/.test(tag) ? tag : 'span';
      const natural: Css = {strong: {'font-weight': 'bold'}, b: {'font-weight': 'bold'}, em: {'font-style': 'italic'}, i: {'font-style': 'italic'}}[name] as Css ?? {};
      for (const [property, value] of Object.entries(natural)) {
        // <strong> is only "bolder": inside a light text, it would stop at the normal weight
        const isLight = property === 'font-weight' && /^[1-3]00$/.test(outside['font-weight']!);
        if (own[property] === value && !isLight) delete own[property];
      }
      return `<${name}${attributes(node)}${className ? ` class="${className}"` : ''}${css(own)}>${inner}</${name}>`;
    })
    .join('');
}

/** The width of an image. Old Outlook ignores CSS and shows the real size of the file without the attribute. */
export function imageWidth(image: WebBox, context: Context): number {
  const width = image.style.length('width', context.width);
  if (width === undefined) {
    context.problems.add('error', `<img src="${image.attributes.src ?? ''}"> needs a width: without it, Outlook shows its real size`, image.at);
    return 0;
  }
  const max = image.style.length('max-width', context.width) ?? Infinity;
  return Math.round(Math.min(width, max, context.width));
}

export function checkImage(image: WebBox, context: Context) {
  const {src = ''} = image.attributes;
  if (image.attributes.alt === undefined) context.problems.add('warning', `<img src="${src}"> has no alt text: many readers block images`, image.at);
  if (!/^(https?:|cid:|data:|\{\{)/i.test(src)) {
    context.problems.add('warning', `<img src="${src}"> will not load in a mail: use a full address, starting with https://`, image.at);
  }
}

function inlineImage(image: WebBox, context: Context): string {
  checkImage(image, context);
  const width = imageWidth(image, context);
  const {src = '', alt = '', title} = image.attributes;
  return `<img src="${escapeAttribute(src)}" alt="${escapeAttribute(alt)}"${title ? ` title="${escapeAttribute(title)}"` : ''} width="${width}"${css({
    width: `${width}px`, height: 'auto', border: '0', 'vertical-align': image.style.get('vertical-align'),
  })}>`;
}

