/** Writes the result of each example of the documentation: `bun run docs` */
import {describe, PostierError, translate, type Problem} from '../src/index.ts';

const DOCS = new URL('../../../docs/', import.meta.url).pathname;

export const readDocs = () =>
  Promise.all([...new Bun.Glob('*/*.md').scanSync(DOCS)].sort().map(async (name) => ({name, path: DOCS + name, text: await Bun.file(DOCS + name).text()})));

/** The useful part of a mail, without what repeats on every line */
function excerpt(html: string): string {
  const mail = translate(html);
  const media = /<style>\n(\s*@media[\s\S]*?)\n\s*<\/style>/.exec(mail)?.[1];
  const body = mail.slice(mail.indexOf('<td align="left">') + 18, mail.lastIndexOf('\n            </td>'));
  const dedent = (text: string) => {
    const margin = Math.min(...text.split('\n').map((line) => /^ */.exec(line)![0].length));
    return text.split('\n').map((line) => line.slice(margin)).join('\n');
  };
  return [media && `<style>\n${dedent(media).replace(/^/gm, '  ')}\n</style>`, dedent(body)]
    .filter(Boolean)
    .join('\n')
    .replaceAll(' role="presentation" cellpadding="0" cellspacing="0" border="0"', ' …')
    .replaceAll('font-family:Times, serif;font-size:16px;color:#000000', '…');
}

/** What the terminal shows for a page */
export function problems(html: string): string {
  const list: Problem[] = [];
  try {
    translate(html, {onWarning: (problem) => list.push(problem)});
  } catch (error) {
    if (!(error instanceof PostierError)) throw error;
    list.push(...error.problems);
  }
  return list.map((problem) => `${problem.level.padEnd(8)} ${describe({...problem, source: 'mail.html'})}`).join('\n');
}

/** What follows an example, in each language, and how to write it again */
const RESULTS: [words: string, language: string, write: (html: string) => string][] = [
  ['Devient|Becomes', 'html', excerpt],
  ['Le mail complet|The whole mail', 'html', (html) => translate(html).trimEnd()],
  ['Affiche|Prints', '', problems],
];

/** Every ```html block followed by one of these words and another block */
export const update = (doc: string) =>
  RESULTS.reduce(
    (text, [words, language, write]) =>
      text.replace(
        new RegExp(`(\`\`\`html\\n((?:(?!\`\`\`)[\\s\\S])*)\`\`\`\\n\\n(?:${words}) ?:\\n\\n\`\`\`${language}\\n)[\\s\\S]*?\`\`\``, 'g'),
        (_, start: string, input: string) => `${start}${write(input)}\n\`\`\``,
      ),
    doc,
  );

if (import.meta.main) for (const {path, text} of await readDocs()) await Bun.write(path, update(text));
