/**
 * The mail model: the few shapes that every email client can draw.
 * Widths are whole pixels, already computed: nothing is left for the client to guess.
 */
export type Css = Record<string, string>;
export type Align = 'left' | 'center' | 'right';
export type Valign = 'top' | 'middle' | 'bottom' | 'baseline';

/** A paragraph, a heading or a line of text */
export type Text = {kind: 'text'; tag: string; css: Css; html: string; className: string};
export type Image = {kind: 'image'; width: number; height?: number; attributes: Record<string, string>; css: Css; link?: string; align: Align; className: string};
export type Button = {
  kind: 'button';
  attributes: Record<string, string>;
  html: string;
  css: Css;
  paint: Css;
  padding: number[];
  /** Takes the whole width instead of fitting its text */
  full: boolean;
  align: Align;
  className: string;
  paintClass: string;
};
/** Empty vertical space: margins don't work everywhere */
export type Spacer = {kind: 'spacer'; height: number};
/** HTML that already works in a mail, such as a list or a table of data */
export type Raw = {kind: 'raw'; html: string};
/** A frame around other blocks */
export type Frame = {
  kind: 'frame';
  /** Full width when missing */
  width?: number;
  fit: boolean;
  align: Align;
  paint: Css;
  padding: number[];
  height?: number;
  valign: Valign;
  children: Block[];
  /** On the frame itself, to hide it for example */
  className: string;
  paintClass: string;
  paddingClass: string;
};
export type Cell = {
  kind: 'cell';
  width: number;
  align?: Align;
  valign: Valign;
  paint: Css;
  nowrap: boolean;
  children: Block[];
  className: string;
};
export type Gap = {kind: 'gap'; width: number; className: string};
/** Blocks side by side */
export type Columns = {kind: 'columns'; cells: (Cell | Gap)[]};

export type Block = Text | Image | Button | Spacer | Raw | Frame | Columns;

/** Styles that only apply on some screens: each element that changes gets a class */
export class Responsive {
  private readonly rules = new Map<string, string[]>();
  private readonly names = new Map<string, string>();

  /** Returns the class to put on the element, or nothing if it never changes */
  className(changes: [query: string, css: Css][]): string {
    const useful = changes.filter(([, css]) => Object.keys(css).length > 0);
    if (useful.length === 0) return '';

    const key = JSON.stringify(useful);
    const known = this.names.get(key);
    if (known) return known;

    const name = `p${this.names.size + 1}`;
    this.names.set(key, name);
    for (const [query, css] of useful) {
      const body = Object.entries(css).map(([property, value]) => `${property}:${value}!important`).join(';');
      this.rules.set(query, [...(this.rules.get(query) ?? []), `.${name}{${body}}`]);
    }
    return name;
  }

  /** The widest screens first, so that the narrowest ones win */
  toString() {
    const width = (query: string) => Number(/max-width: ([\d.]+)/.exec(query)?.[1] ?? 0);
    return [...this.rules]
      .sort(([a], [b]) => width(b) - width(a))
      .map(([query, rules]) => `@media ${query} {\n${rules.map((rule) => `  ${rule}`).join('\n')}\n}`)
      .join('\n');
  }
}
