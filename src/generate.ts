import type {Align, Block, Button, Cell, Columns, Css, Frame, Gap, Image} from './mail.ts';
import {css, escapeAttribute} from './rules/html.ts';
import {writeSides} from './values.ts';

/**
 * From the mail model to text.
 * `<!--[if mso]>` is only read by old Outlook on Windows, and hides what the other clients don't need.
 */
const TABLE = '<table role="presentation" cellpadding="0" cellspacing="0" border="0"';

const indent = (html: string) => html.split('\n').map((line) => `  ${line}`).join('\n');
const classes = (...names: string[]) => {
  const list = names.filter(Boolean).join(' ');
  return list ? ` class="${list}"` : '';
};
const background = (paint: Css) => (paint['background-color'] && paint['background-color'] !== 'transparent' ? ` bgcolor="${paint['background-color']}"` : '');
const sides = (values: number[]): Css => (values.some(Boolean) ? {padding: writeSides(values)} : {});
const MARGINS: Record<Align, Css> = {left: {}, center: {margin: '0 auto'}, right: {margin: '0 0 0 auto'}};

export const generateBlocks = (blocks: Block[]) => blocks.map(generate).join('\n');

function generate(block: Block): string {
  switch (block.kind) {
    case 'text':
      return `<${block.tag}${classes(block.className)}${css(block.css)}>${block.html}</${block.tag}>`;
    case 'raw':
      return block.html;
    case 'spacer':
      return `${TABLE} width="100%"><tr><td height="${block.height}"${css({height: `${block.height}px`, 'font-size': '0', 'line-height': `${block.height}px`})}>&nbsp;</td></tr></table>`;
    case 'image':
      return image(block);
    case 'button':
      return button(block);
    case 'frame':
      return frame(block);
    case 'columns':
      return row(block);
  }
}

function image({width, height, attributes, css: own, link, align, className}: Image): string {
  const names = Object.entries(attributes).map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`).join('');
  const tag = `<img${names} width="${width}"${classes(className)}${css({display: 'block', width: '100%', 'max-width': `${width}px`, height: height === undefined ? 'auto' : `${height}px`, border: '0', ...own})}>`;
  const linked = link === undefined ? tag : `<a${link}>${tag}</a>`;
  return align === 'left' ? linked : table(linked, {align, width});
}

/** A table that shrinks on small screens. Old Outlook ignores max-width, so it gets its own fixed table. */
function table(content: string, {align, width}: {align: Align; width: number}, className = '', cell = ''): string {
  return [
    `<!--[if mso]><table role="presentation" align="${align}" width="${width}" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->`,
    `${TABLE} width="100%"${classes(className)}${css({'max-width': `${width}px`, ...MARGINS[align]})}>`,
    '  <tr>',
    `    <td${cell}>`,
    indent(indent(indent(content))),
    '    </td>',
    '  </tr>',
    '</table>',
    '<!--[if mso]></td></tr></table><![endif]-->',
  ].join('\n');
}

function frame({width, fit, align, paint, padding, height, valign, children, className, paintClass, paddingClass}: Frame): string {
  const empty: Css = children.length === 0 ? {'font-size': '0', 'line-height': '0'} : {};
  const cell = `${height === undefined ? '' : ` height="${height}"`}${valign === 'top' ? '' : ` valign="${valign}"`}${background(paint)}${classes(paintClass, paddingClass)}${css({
    ...(height === undefined ? {} : {height: `${height}px`}),
    ...paint,
    ...sides(padding),
    ...empty,
  })}`;
  const content = generateBlocks(children) || '&nbsp;';
  if (width !== undefined) return table(content, {align, width}, className, cell);

  const size = fit ? (align === 'left' ? '' : ` align="${align}"`) : ' width="100%"';
  return [`${TABLE}${size}${classes(className)}${css(fit ? MARGINS[align] : {})}>`, '  <tr>', `    <td${cell}>`, indent(indent(indent(content))), '    </td>', '  </tr>', '</table>'].join('\n');
}

/** Old Outlook ignores padding on links, but follows mso-padding-alt on the cell around */
function button({attributes, html, css: text, paint, padding, full, align, className, paintClass}: Button): string {
  const names = Object.entries(attributes).map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`).join('');
  const useful = Object.fromEntries(Object.entries(text).filter(([property, value]) => value !== 'normal' && (value !== 'none' || property === 'text-decoration')));
  const inside = sides(padding);
  const alt: Css = inside.padding ? {'mso-padding-alt': inside.padding} : {};
  const link = `<a${names}${classes(className)}${css({display: full ? 'block' : 'inline-block', ...useful, ...inside})}>${html}</a>`;
  return [
    `${TABLE}${full ? ' width="100%"' : align === 'left' ? '' : ` align="${align}"`}${css(full ? {} : MARGINS[align])}>`,
    '  <tr>',
    `    <td align="${text['text-align']}"${background(paint)}${classes(paintClass)}${css({...paint, ...alt})}>${link}</td>`,
    '  </tr>',
    '</table>',
  ].join('\n');
}

function row({cells}: Columns): string {
  const write = (cell: Cell | Gap) => {
    if (cell.kind === 'gap') return `    <td width="${cell.width}"${classes(cell.className)}${css({width: `${cell.width}px`, 'font-size': '0', 'line-height': '0'})}>&nbsp;</td>`;
    const style = {width: `${cell.width}px`, ...(cell.nowrap ? {'white-space': 'nowrap'} : {}), ...cell.paint};
    return [
      `    <td width="${cell.width}"${cell.align ? ` align="${cell.align}"` : ''} valign="${cell.valign}"${background(cell.paint)}${classes(cell.className)}${css(style)}>`,
      indent(indent(indent(generateBlocks(cell.children)))),
      '    </td>',
    ].join('\n');
  };
  return [`${TABLE} width="100%">`, '  <tr>', ...cells.map(write), '  </tr>', '</table>'].join('\n');
}

export type Page = {
  lang?: string;
  dir?: string;
  title: string;
  width: number;
  /** Color of the window around the mail */
  background?: string;
  bodyClass: string;
  preview: string;
  fonts: string[];
  media: string;
  blocks: Block[];
};

/** The whole document, with what each client needs in its head */
export function generatePage({lang, dir, title, width, background: color, bodyClass, preview, fonts, media, blocks}: Page): string {
  const styles = [...fonts, media].filter(Boolean).join('\n');
  const body: Css = color ? {'background-color': color} : {};
  return `<!doctype html>
<html${lang ? ` lang="${escapeAttribute(lang)}"` : ''}${dir ? ` dir="${escapeAttribute(dir)}"` : ''} xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <title>${title}</title>
  <!--[if mso]>
  <xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml>
  <style>table {border-collapse: collapse; mso-table-lspace: 0; mso-table-rspace: 0}</style>
  <![endif]-->${styles ? `\n  <style>\n${indent(indent(styles))}\n  </style>` : ''}
</head>
<body${classes(bodyClass)}${css({margin: '0', padding: '0', ...body})}>
${preview ? `  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${preview}</div>\n` : ''}  ${TABLE} width="100%"${color ? ` bgcolor="${color}"` : ''}${classes(bodyClass)}${css(body)}>
    <tr>
      <td align="center">
${indent(indent(indent(indent(table(generateBlocks(blocks), {align: 'center', width}, '', ' align="left"')))))}
      </td>
    </tr>
  </table>
</body>
</html>
`;
}
