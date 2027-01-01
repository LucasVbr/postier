# Pastel for Starlight

The colors, round shapes and font of [Pastel](https://github.com/LucasVbr/pastel), for [Starlight](https://starlight.astro.build).

```ts
starlight({
  title: 'My project',
  plugins: [pastel()],
});
```

| Option | Default | Description |
|---|---|---|
| `nav` | `[]` | Links at the top of each page: `{label: 'Demos', translations: {fr: 'Démos'}, link: '/demos/'}` |
| `sidebar` | `true` | `false` hides the menu on the left on large screens, for a site with a few pages |
| `diagrams` | `false` | Draws each `<div class="mermaid">`. Needs the `mermaid` package |
