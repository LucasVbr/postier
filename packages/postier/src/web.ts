import type {ChildNode, Element} from 'domhandler';
import type {At, Problems} from './problems.ts';
import type {Style} from './style.ts';

/**
 * The web model: the page as the browser sees it, without HTML nor CSS syntax left.
 * `variants` holds the style of the same box on other screens, one per media query.
 */
export type WebBox = {
  kind: 'box';
  tag: string;
  attributes: Record<string, string>;
  style: Style;
  variants: Style[];
  children: WebNode[];
  at: At;
};
export type WebText = {kind: 'text'; text: string};
export type WebNode = WebBox | WebText;

const FORBIDDEN: Record<string, string> = {
  iframe: 'link to the page instead',
  video: 'use an image that links to the video',
  audio: 'link to the file instead',
  canvas: 'use an image',
  svg: 'use a PNG or JPEG image: most clients remove SVG',
  form: 'link to a page with the form',
  input: 'link to a page with the form',
  select: 'link to a page with the form',
  textarea: 'link to a page with the form',
  button: 'use a link: a button does nothing in a mail',
  object: 'use an image',
  embed: 'use an image',
};

export function readWeb(element: Element, styles: Map<Element, Style>[], locate: (element: Element) => At, problems: Problems): WebBox {
  const read = (node: ChildNode): WebNode[] => {
    if (node.type === 'text') return [{kind: 'text', text: node.data}];
    if (node.type === 'script') problems.add('warning', '<script> is removed: scripts never run in a mail', locate(node as Element));
    if (node.type !== 'tag') return [];

    const advice = FORBIDDEN[node.name];
    if (advice) {
      problems.add('error', `<${node.name}> does not work in a mail: ${advice}`, locate(node));
      return [];
    }
    return [readWeb(node, styles, locate, problems)];
  };

  const [style, ...variants] = styles.map((map) => map.get(element)!);
  return {
    kind: 'box',
    tag: element.name,
    attributes: element.attribs,
    style: style!,
    variants,
    children: element.children.flatMap(read),
    at: locate(element),
  };
}

export const isBlank = (node: WebNode) => node.kind === 'text' && !node.text.trim();

const display = (node: WebNode) => (node.kind === 'text' ? 'inline' : node.style.get('display'));

/** Hidden on every screen */
export const isHidden = (node: WebNode) =>
  node.kind === 'box' && display(node) === 'none' && node.variants.every((style) => style.get('display') === 'none');

/** A box that stays in the line, like a word, but has its own size */
export const isAtomic = (node: WebNode): boolean =>
  node.kind === 'box' && (/^inline-/.test(display(node)) || (node.tag === 'img' && display(node) !== 'block'));

/** Takes a whole line. A plain <a> or <span> does too when it contains such a box. */
export const isBlock = (node: WebNode): boolean =>
  node.kind === 'box' && !isHidden(node) && !isAtomic(node) && (display(node) !== 'inline' || node.children.some(isBlock));
