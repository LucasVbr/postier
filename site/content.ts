/** The texts of the site that are not in docs/ */
export type Language = 'en' | 'fr';
export type PageName = 'home' | 'guide' | 'translation' | 'demos';
type Page = {path: string; menu: string; title: string; description: string};
type Site = {
  name: string;
  folder: string;
  pages: Record<PageName, Page>;
  texts: {
    skip: string; menu: string; summary: string;
    headline: string; lead: string; start: string; seeDemos: string;
    points: [title: string, text: string, page: PageName, more: string][];
    demosIntro: string; choice: string; screen: string; computer: string; phone: string;
    page: string; mail: string; open: string; source: string;
    size: (kilobytes: string) => string;
    warnings: (count: number) => string; warningsIntro: string; noWarning: string;
  };
};

export const LANGUAGES: Record<Language, Site> = {
  en: {
    name: 'English',
    folder: '',
    pages: {
      home: {path: '', menu: 'Home', title: 'postier: write emails like web pages', description: 'Postier translates flexbox, grid and modern CSS into the tables that every email client understands.'},
      guide: {path: 'guide/', menu: 'Guide', title: 'Writing an email with postier', description: 'How to write an email with postier: options, recipes, templates, and what each client shows.'},
      translation: {path: 'translation/', menu: 'How it works', title: 'How postier translates a page into an email', description: 'Every step and every rule, from the CSS of a page to the tables of an email.'},
      demos: {path: 'demos/', menu: 'Demos', title: 'Demos: one email, eleven design systems | postier', description: 'The same email written with Bootstrap, Tailwind, Pico and others, next to its translation.'},
    },
    texts: {
      skip: 'Skip to the content', menu: 'Main menu', summary: 'On this page',
      headline: 'Write emails like web pages',
      lead: 'Use flexbox, grid, variables, or your favorite CSS framework. Postier turns your page into the tables that every email client understands, even old Outlook.',
      start: 'Write an email', seeDemos: 'See the demos',
      points: [
        ['The same layout', 'Every width is computed in advance, as a browser would do. Each demo is compared with its page, word by word.', 'translation', 'How it works'],
        ['Your CSS framework', 'Bootstrap, Tailwind, Pico, Bulma: the same order email, written with eleven of them.', 'demos', 'Compare them'],
        ['No silent loss', 'What an email can’t show is an error or a warning, with its file and its line.', 'guide', 'Read the guide'],
      ],
      demosIntro: 'The same email, written with eleven design systems. On the left, the web page. On the right, the email that postier makes from it: only tables, with the style on each element.',
      choice: 'Design systems', screen: 'Screen', computer: 'Computer', phone: 'Phone',
      page: 'Web page', mail: 'Email', open: 'Open', source: 'Source of the page',
      size: (kilobytes) => `The email weighs ${kilobytes} KB.`,
      warnings: (count) => `${count} ${count === 1 ? 'detail' : 'details'} lost in the email`,
      warningsIntro: 'This is what postier says while translating. The layout stays right.',
      noWarning: 'Nothing is lost in the email.',
    },
  },
  fr: {
    name: 'Français',
    folder: 'fr/',
    pages: {
      home: {path: '', menu: 'Accueil', title: 'postier : écrire des mails comme des pages web', description: 'Postier traduit flexbox, grid et le CSS moderne en tableaux que toutes les messageries comprennent.'},
      guide: {path: 'guide/', menu: 'Guide', title: 'Écrire un mail avec postier', description: 'Comment écrire un mail avec postier : options, recettes, templates, et ce que chaque messagerie affiche.'},
      translation: {path: 'traduction/', menu: 'Comment ça marche', title: 'Comment postier traduit une page en mail', description: 'Toutes les étapes et toutes les règles, du CSS d’une page aux tableaux d’un mail.'},
      demos: {path: 'demos/', menu: 'Démos', title: 'Démos : un mail, onze design systems | postier', description: 'Le même mail écrit avec Bootstrap, Tailwind, Pico et d’autres, à côté de sa traduction.'},
    },
    texts: {
      skip: 'Aller au contenu', menu: 'Menu principal', summary: 'Sur cette page',
      headline: 'Écris tes mails comme des pages web',
      lead: 'Utilise flexbox, grid, des variables ou ton framework CSS préféré. Postier transforme ta page en tableaux que toutes les messageries comprennent, même l’ancien Outlook.',
      start: 'Écrire un mail', seeDemos: 'Voir les démos',
      points: [
        ['La même mise en page', 'Chaque largeur est calculée à l’avance, comme le ferait un navigateur. Chaque démo est comparée à sa page, mot par mot.', 'translation', 'Comment ça marche'],
        ['Ton framework CSS', 'Bootstrap, Tailwind, Pico, Bulma : le même mail de commande, écrit avec onze d’entre eux.', 'demos', 'Les comparer'],
        ['Rien ne se perd en silence', 'Ce qu’un mail ne peut pas montrer est une erreur ou un avertissement, avec son fichier et sa ligne.', 'guide', 'Lire le guide'],
      ],
      demosIntro: 'Le même mail, écrit avec onze design systems. À gauche, la page web. À droite, le mail que postier en fait : seulement des tableaux, avec le style sur chaque élément.',
      choice: 'Design systems', screen: 'Écran', computer: 'Ordinateur', phone: 'Téléphone',
      page: 'Page web', mail: 'Mail', open: 'Ouvrir', source: 'Le code de la page',
      size: (kilobytes) => `Le mail pèse ${kilobytes.replace('.', ',')} Ko.`,
      warnings: (count) => `${count} ${count === 1 ? 'détail perdu' : 'détails perdus'} dans le mail`,
      warningsIntro: 'C’est ce que postier dit pendant la traduction. La mise en page reste juste.',
      noWarning: 'Rien n’est perdu dans le mail.',
    },
  },
};

/** The pages of test/frameworks, in the order of the menu */
export const DEMOS: {id: string; name: string; text: Record<Language, string>}[] = [
  {id: 'pastel', name: 'Pastel', text: {en: 'Variables, layers and light-dark(): the email follows the dark mode too.', fr: 'Des variables, des couches et light-dark() : le mail suit aussi le mode sombre.'}},
  {id: 'bootstrap', name: 'Bootstrap', text: {en: 'Its rows have negative margins, which become cells of the right width.', fr: 'Ses rangées ont des marges négatives, qui deviennent des cellules de la bonne largeur.'}},
  {id: 'tailwind', name: 'Tailwind', text: {en: 'Only classes, with oklch() colors and @property.', fr: 'Seulement des classes, avec des couleurs oklch() et @property.'}},
  {id: 'pico', name: 'Pico', text: {en: 'Almost no class. The header of the card touches its edges.', fr: 'Presque aucune classe. L’en-tête de la carte touche ses bords.'}},
  {id: 'bulma', name: 'Bulma', text: {en: 'Columns that go below one another on a phone.', fr: 'Des colonnes qui passent les unes sous les autres sur téléphone.'}},
  {id: 'daisyui', name: 'daisyUI', text: {en: 'Components on top of Tailwind, with nested CSS and color-mix().', fr: 'Des composants au-dessus de Tailwind, avec du CSS imbriqué et color-mix().'}},
  {id: 'foundation', name: 'Foundation', text: {en: 'A grid with margins instead of padding between the columns.', fr: 'Une grille avec des marges au lieu de padding entre les colonnes.'}},
  {id: 'openprops', name: 'Open Props', text: {en: 'Only variables: the components are written in the page.', fr: 'Seulement des variables : les composants sont écrits dans la page.'}},
  {id: 'milligram', name: 'Milligram', text: {en: 'A very small framework, with rows wider than their parent.', fr: 'Un tout petit framework, avec des rangées plus larges que leur parent.'}},
  {id: 'simple', name: 'Simple.css', text: {en: 'No class at all, except for the button and the note.', fr: 'Aucune classe, sauf pour le bouton et la note.'}},
  {id: 'water', name: 'Water.css', text: {en: 'No class at all.', fr: 'Aucune classe du tout.'}},
];
