One page for each CSS framework. `bun test` translates them, and `bun run compare frameworks` compares them with a browser.

`tailwind.css` and `daisyui.css` are built files (Tailwind 4.3.5, daisyUI 5.8.3). To build them again after changing their page:

```bash
echo '@import "tailwindcss"; @source "./tailwind.html";' > in.css
bunx @tailwindcss/cli -i in.css -o tailwind.css
```

For daisyUI, add `@plugin "daisyui";` and use `daisyui.html`.
