/** Writes the result of each example of the documentation: `bun run docs` */
import {translate} from '../src/index.ts';

const DOC = new URL('../docs/traduction.md', import.meta.url);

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

/** Every ```html block followed by "Devient :" and another block */
export const update = (doc: string) =>
  doc.replace(/(```html\n([\s\S]*?)```\n\nDevient :\n\n```html\n)[\s\S]*?```/g, (_, start: string, input: string) => `${start}${excerpt(input)}\n\`\`\``);

if (import.meta.main) await Bun.write(DOC, update(await Bun.file(DOC).text()));
