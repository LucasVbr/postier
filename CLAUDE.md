# postier

Translates modern HTML and CSS into email-safe tables. Read `docs/en/translation.md` first: it explains every step and rule.

HTML + CSS -> web model (`src/web.ts`) -> rules (`src/rules/`) -> mail model (`src/mail.ts`) -> HTML (`src/generate.ts`)

- Never lose something silently: an error if the layout would be wrong, a warning if only a detail is lost. Both name the file and line.
- `translate()` stays pure, without access to files. `src/file.ts` and `src/cli.ts` read the disk, and must run in Node too.
- Widths in the mail model are whole pixels, already computed.
- For a new rule: add a test, and a case in `test/pages/`, then run `bun test`, `bun run typecheck` and `bun run compare`.
- Run `bun run docs` when the output changes: a test checks the examples of the documentation.
- `site/` is the website (https://projects.lucasvbr.dev/postier/), made with Starlight from `docs/` and `test/frameworks/`. Run `bun run site` after changing them: it fails on a broken link. Its theme is `@lucasvbr/pastel-starlight`, from the repository of Pastel.
- Branches follow gitflow. `main` is production: Dokploy deploys the site on every push to it. `develop` gathers the work: `feature/*` start from `develop` and return to it by PR. `release/*` start from `develop`, go to `main` with a `vX.Y.Z` tag, then back to `develop`. `hotfix/*` start from `main` and go to `main` and `develop`. Merge with a merge commit, never squash or rebase.
- Commits and PRs in English. The documentation exists in English (`docs/en/`) and French (`docs/fr/`): change both together, a test checks that they have the same structure. Don't publish on npm without asking.

Default to using Bun instead of Node.js.

- Use `bun <file>` instead of `node <file>` or `ts-node <file>`
- Use `bun test` instead of `jest` or `vitest`
- Use `bun check` instead of `tsc --noEmit`
- Use `bun build <file.html|file.ts|file.css>` instead of `webpack` or `esbuild`
- Use `bun install` instead of `npm install` or `yarn install` or `pnpm install`
- Use `bun run <script>` instead of `npm run <script>` or `yarn run <script>` or `pnpm run <script>`
- Use `bunx <package> <command>` instead of `npx <package> <command>`
- Bun automatically loads .env, so don't use dotenv.

## APIs

- `Bun.serve()` supports WebSockets, HTTPS, and routes. Don't use `express`.
- `bun:sqlite` for SQLite. Don't use `better-sqlite3`.
- `Bun.redis` for Redis. Don't use `ioredis`.
- `Bun.sql` for Postgres. Don't use `pg` or `postgres.js`.
- `WebSocket` is built-in. Don't use `ws`.
- Prefer `Bun.file` over `node:fs`'s readFile/writeFile
- Bun.$`ls` instead of execa.

## Testing

Use `bun test` to run tests.

```ts#index.test.ts
import { test, expect } from "bun:test";

test("hello world", () => {
  expect(1).toBe(1);
});
```

## Type checking

Use `bun check` to type check the project. It reads `tsconfig.json` and reports the same errors as `tsc`.

- `bun check src/index.ts` checks one file and what it imports
- `bun --check src/index.ts`, `bun test --check` and `bun build --check` type check first, and do nothing else if there is an error
