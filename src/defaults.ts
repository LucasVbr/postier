/** What browsers apply before any stylesheet. The body has no margin here: a mail has no use for it. */
export const BROWSER_CSS = `
html, body, div, p, section, article, header, footer, main, nav, aside, address, figure, figcaption, blockquote,
h1, h2, h3, h4, h5, h6, ul, ol, dl, dt, dd, pre, hr, center, form, fieldset, details, summary, hgroup { display: block }
li { display: list-item }
table { display: table; border-collapse: separate; border-spacing: 2px }
head, style, script, title, meta, link, template, [hidden] { display: none }
p, blockquote, figure, ul, ol, dl, pre { margin: 1em 0 }
blockquote, figure { margin-left: 40px; margin-right: 40px }
dd { margin-left: 40px }
h1 { font-size: 2em; margin: 0.67em 0 }
h2 { font-size: 1.5em; margin: 0.83em 0 }
h3 { font-size: 1.17em; margin: 1em 0 }
h4 { margin: 1.33em 0 }
h5 { font-size: 0.83em; margin: 1.67em 0 }
h6 { font-size: 0.67em; margin: 2.33em 0 }
h1, h2, h3, h4, h5, h6, b, strong, th { font-weight: bold }
i, em, cite, dfn, var, address { font-style: italic }
u, ins { text-decoration: underline }
s, del, strike { text-decoration: line-through }
a[href] { color: #0000ee; text-decoration: underline }
small, sub, sup { font-size: smaller }
code, kbd, samp, pre { font-family: monospace }
pre { white-space: pre }
mark { background-color: #ffff00 }
ul, ol { padding-left: 40px }
ul { list-style-type: disc }
ol { list-style-type: decimal }
center { text-align: center }
th { text-align: center-by-default }
td, th { vertical-align: middle; padding: 1px }
hr { margin: 0.5em 0; border: 0 solid #808080; border-top-width: 1px }
button, img { display: inline-block }
`;

/** Properties that children receive from their parent */
export const INHERITED = new Set([
  'color', 'color-scheme', 'direction', 'font-family', 'font-size', 'font-style', 'font-weight', 'letter-spacing', 'line-height',
  'list-style-type', 'overflow-wrap', 'text-align', 'text-shadow', 'text-transform', 'white-space', 'word-break',
]);

const SIDES = ['top', 'right', 'bottom', 'left'];

/** Properties with a translation */
export const SUPPORTED = new Set([
  ...INHERITED,
  ...SIDES.flatMap((side) => [`margin-${side}`, `padding-${side}`, `border-${side}-width`, `border-${side}-style`, `border-${side}-color`]),
  'display', 'width', 'min-width', 'max-width', 'height', 'min-height', 'box-sizing',
  'background-color', 'background-image', 'background-position', 'background-size', 'background-repeat',
  'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis', 'order', 'row-gap', 'column-gap',
  'align-items', 'align-self', 'justify-content', 'justify-items', 'justify-self',
  'grid-template-columns', 'grid-column-start', 'grid-column-end', 'grid-auto-flow', 'grid-template-rows', 'grid-auto-rows',
  'text-decoration', 'vertical-align', 'border-collapse', 'border-spacing', 'table-layout',
]);

/** Copied as they are: clients that don't know them ignore them, and the layout stays right */
export const COPIED = new Set(['border-radius', 'box-shadow', 'opacity', 'overflow']);

/** Ignored without a word: they have no visible effect on a mail, or only repeat another property */
export const SILENT = /^(-webkit-|-moz-|-ms-|-o-|mso-|font-display|font-synthesis|font-feature-settings|font-kerning|text-rendering|text-wrap|text-size-adjust|appearance|cursor|tab-size|hyphens|align-content|isolation|user-select|pointer-events|list-style-position|unicode-bidi|font-stretch|font-variant|font-optical-sizing|accent-color|scroll-|scrollbar-|font-variation-settings|interpolate-size|print-|line-break)/;
