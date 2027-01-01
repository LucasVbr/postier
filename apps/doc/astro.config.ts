import starlight from '@astrojs/starlight';
import pastel from '@lucasvbr/pastel-starlight';
import {defineConfig} from 'astro/config';

export default defineConfig({
  site: 'https://projects.lucasvbr.dev',
  base: '/postier',
  trailingSlash: 'always',
  redirects: {'/fr/traduction/': '/postier/fr/translation/'},
  integrations: [
    starlight({
      title: 'postier',
      logo: {light: '../../docs/icon-light.svg', dark: '../../docs/icon-dark.svg', alt: ''},
      favicon: '/favicon.svg',
      social: [
        {icon: 'github', label: 'GitHub', href: 'https://github.com/LucasVbr/postier'},
        {icon: 'npm', label: 'npm', href: 'https://www.npmjs.com/package/@lucasvbr/postier'},
      ],
      locales: {root: {label: 'English', lang: 'en'}, fr: {label: 'Français', lang: 'fr'}},
      // The titles are numbered, and there are many of them: the third level would fill the menu
      tableOfContents: {minHeadingLevel: 2, maxHeadingLevel: 2},
      sidebar: [
        {label: 'Guide', slug: 'guide'},
        {label: 'How it works', translations: {fr: 'Comment ça marche'}, slug: 'translation'},
        {label: 'Demos', translations: {fr: 'Démos'}, link: '/demos/'},
      ],
      plugins: [
        pastel({
          nav: [
            {label: 'Guide', link: '/guide/'},
            {label: 'How it works', translations: {fr: 'Comment ça marche'}, link: '/translation/'},
            {label: 'Demos', translations: {fr: 'Démos'}, link: '/demos/'},
          ],
          sidebar: false,
          diagrams: true,
        }),
      ],
      credits: false,
    }),
  ],
});
