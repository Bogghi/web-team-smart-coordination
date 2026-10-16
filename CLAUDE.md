# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Team calendar ("Presenze Ufficio") for coordinating smart-working days so at least one person is always in the office. Stack: Bun · Vue 3 · Tailwind v4 · libSQL/SQLite · Vercel. UI text is Italian.

## Commands

```sh
bun install
bun run dev                      # Vite on :5173; API served by the same process, data in ./local.db
bun run build                    # vite build -> dist/
bun test                         # all tests
bun test -t "smart booking"      # single test by name
```

## Architecture

- **Single API handler**: `server/app.ts` exports `handle(Request): Promise<Response>` — a plain Web-standard fetch handler with manual routing on `"METHOD /api/path"`. It is reused everywhere:
  - Production: `api/index.ts` re-exports it as Vercel `GET/POST/PUT`; `vercel.json` rewrites `/api/*` to `/api?__path=$1`.
  - Dev: a Vite plugin in `vite.config.ts` adapts Node req/res to `handle`.
  - Tests: `server/app.test.ts` calls `handle` directly with an in-memory DB via `useDb(createClient({ url: ":memory:" }))`.
- **DB**: `@libsql/client`; `file:local.db` locally, Turso via `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN` in prod. Schema is created lazily on first request (`init()`); later columns are added with `ALTER TABLE` and the "duplicate column" error swallowed (no migrations framework).
- **Presence model**: only deviations are stored (`presence` rows with `smart`/`off`); no row = in office. Rules (last-person-of-the-team-in-office — `users.team`, self-declared free text, `''` = no team — `MAX_SMART_PER_MONTH`) are enforced in a single SQL statement in `setPresence` so concurrent bookings can't race — keep checks inside that statement.
- **Auth**: custom email/password (scrypt) with `sid` cookie sessions in the `sessions` table; optional `ALLOWED_EMAIL_DOMAIN` restricts signup.
- **Frontend**: `src/` Vue 3 SPA (`App.vue`, `Calendar.vue`, `Login.vue`, `ThemeToggle.vue`); `src/api.ts` is the fetch wrapper. Dark mode default, toggle stored in localStorage. Per-user color from `COLORS` in `server/app.ts`.

## Gotchas

- Imports of server code from `api/` must use the `.js` extension (`../server/app.js`) — Vercel's ESM runtime crashes otherwise.
- Pushing to `main` auto-deploys on Vercel; commits must use a GitHub-linked author email or the deploy is blocked.
