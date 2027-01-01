import {readFile} from 'node:fs/promises';
import {docsSchema} from '@astrojs/starlight/schema';
import {defineCollection} from 'astro:content';
import type {Loader} from 'astro/loaders';

/** The documentation stays plain Markdown in docs/, easy to read on GitHub. This gives it what Starlight needs. */
const FILES: Record<string, string> = {
  guide: 'en/guide.md',
  translation: 'en/translation.md',
  'fr/guide': 'fr/guide.md',
  'fr/translation': 'fr/traduction.md',
};

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function adapt(text: string, file: string, base: string) {
  const title = /^# (.+)$/m.exec(text)![1]!;
  const body = text
    .replace(/^# .+\n/m, '')
    // The links between languages and the summary are already in the page
    .replace(/^.*(English|Français).*·.*\n/m, '')
    .replace(/^(\d+\. \[.*\]\(#.*\)\n)+/m, '')
    .replace(/```mermaid\n([\s\S]*?)```/g, (_, source: string) => `<div class="mermaid">${escape(source).replace(/\n+/g, '\n')}</div>`)
    .replace(/\]\(([^)#:]+\.md)(#[^)]*)?\)/g, (_, path: string, anchor = '') => {
      const target = new URL(path, `file:///${file}`).pathname.slice(1);
      const id = Object.keys(FILES).find((id) => FILES[id] === target);
      if (!id) throw new Error(`docs/${file}: "${path}" is not on the site`);
      return `](${base}/${id}/${anchor})`;
    });
  return {title, description: /^(?!<|#|```|\s)(.+)$/m.exec(body)?.[1]?.replace(/[*`]|\[|\]\([^)]*\)/g, ''), body};
}

const loader: Loader = {
  name: 'postier-docs',
  async load({store, parseData, renderMarkdown, config, watcher, generateDigest}) {
    const folder = new URL('../docs/', config.root);
    const load = async (id: string) => {
      const file = new URL(FILES[id]!, folder);
      const text = await readFile(file, 'utf8');
      const {title, description, body} = adapt(text, FILES[id]!, config.base.replace(/\/$/, ''));
      const data = await parseData({id, data: {title, description}});
      store.set({id, data, body, digest: generateDigest(text), rendered: await renderMarkdown(body, {fileURL: file})});
    };
    await Promise.all(Object.keys(FILES).map(load));
    watcher?.add(folder.pathname);
    watcher?.on('change', (path) => {
      const id = Object.keys(FILES).find((id) => path.endsWith(`docs/${FILES[id]}`));
      if (id) void load(id);
    });
  },
};

export const collections = {docs: defineCollection({loader, schema: docsSchema()})};
