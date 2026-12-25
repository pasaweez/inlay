# Inlay

A photo collage app that runs in the browser. There is no backend. `index.html` at the root is the old app. `apps/web` is the React app that replaces it. Read `docs/ARCHITECTURE.md` before you add or move code. Words we use: `docs/CONTEXT.md`. Plan: `specs/react-migration/spec.md`. Why: `docs/adr/`.

## Commands

- Node 24 (`.nvmrc`), pnpm 11 (`packageManager`).
- Install: `pnpm install`
- All checks: `pnpm check`. One at a time: `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test:unit`, `pnpm build`. Fix the format: `pnpm format`
- Run the app: `pnpm --filter @inlay/web dev`
- Parity tests: `pnpm test`. Once before that: `pnpm --filter @inlay/parity run install-browsers`
- Image: `docker build --target web -t inlay-web .`, then `docker run --rm -p 8080:8080 inlay-web`. Health path: `/health`.

## Where new code goes

Follow "Folders and lanes" in `docs/ARCHITECTURE.md`. It says which folder may import which, and `pnpm lint` checks it. React only in `ui/`, `main.tsx`, and `editor/useEditor.ts`. Tests sit next to the code as `*.test.ts`.

## Rules

- **Glossary:** code, tests, and docs use the words of `docs/CONTEXT.md`, also for names inside a function.
- **Units:** a number with a unit has the unit last in its name: `marginPercent`, `saveDelayMs`. `Px` alone is not allowed.
- **Comments** say why: a browser limit, a printer limit, or a past bug. Not what the code does.
- **Function size:** split when a part has its own name and can be read alone. Join when you must read both parts to understand one. Lint warns at 60 lines or complexity 15.
- **`index.html` stays byte-identical until the switch.** It is the reference of the parity tests.
- Write simple English.
