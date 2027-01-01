import type {Css, Responsive} from '../mail.ts';
import type {Problems} from '../problems.ts';
import type {Style} from '../style.ts';
import type {WebBox} from '../web.ts';

/** What a rule needs to know about the place it writes in */
export type Context = {
  /** Width available, in pixels */
  width: number;
  /** Width of the whole mail */
  mail: number;
  /** Color behind, to blend transparent colors */
  behind: string;
  /** Link around the current block: clients don't accept a link around a table, so each text gets its own */
  link?: WebBox;
  /** Media queries of the page, in the same order as the variants of each box */
  queries: string[];
  responsive: Responsive;
  problems: Problems;
};

/** The class that carries what changes on other screens, for the properties that `read` returns */
export function vary(box: WebBox, context: Context, read: (style: Style) => Css, extra: [string, Css][] = []): string {
  const base = read(box.style);
  const changes = box.variants.map((variant, i): [string, Css] => [
    context.queries[i]!,
    Object.fromEntries(Object.entries(read(variant)).filter(([property, value]) => base[property] !== value)),
  ]);
  return context.responsive.className([...changes, ...extra]);
}

/** Hides a box on the screens where it is `display: none` */
export const hidden = (box: WebBox, context: Context) => vary(box, context, (style): Css => (style.get('display') === 'none' ? {display: 'none'} : {}));
