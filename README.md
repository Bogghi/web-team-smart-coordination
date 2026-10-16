# Presenze Ufficio

Team calendar for coordinating smart-working days so that at least one person per team is always in the office.

- Default status for every weekday is **office**. Users mark **smart** or **absent**.
- Everyone declares their own team (or joins an existing one by name, case-insensitive). No admin, no teams table: a team exists while someone has its name.
- **Smart** is refused when you would be the last person of your team left in the office, or when you have already used 10 smart days that month (both checked atomically in SQL).
- Each user picks a color (cyan, magenta, yellow). Dark mode by default, with a toggle.
- Desktop: month grid with chips and a side panel. Mobile: Google-Calendar-style month grid with dots and a day agenda below.

Stack: Bun · Vue 3 · Tailwind CSS v4 · SQLite (libSQL) · Vercel.

## Development

```sh
bun install
bun run dev    # http://localhost:5173 — API served by the same Vite process, data in ./local.db
bun test
```

## Structure

```
server/app.ts       API: one fetch handler `handle(Request) → Response`, schema, auth, booking rules
server/app.test.ts  Tests: call `handle` directly against an in-memory SQLite
api/index.ts        Vercel function entry: re-exports `handle` (imports must use `.js`)
vercel.json         Rewrites /api/* → /api?__path=…
vite.config.ts      Vue + Tailwind; dev plugin serving /api via the same `handle`
src/                Vue 3 SPA
  App.vue           Shell: loads the session, switches between Login and Calendar
  Calendar.vue      Month grid (desktop chips / mobile dots + agenda)
  Login.vue         Login / sign-up
  ThemeToggle.vue   Dark/light toggle (localStorage)
  api.ts            fetch wrapper, throws the server's `error` message
public/             Static assets (logo)
```

The same `handle` function serves production (Vercel), dev (Vite middleware) and tests, so there is no separate backend server.

### Data model

| Table      | Purpose |
|------------|---------|
| `users`    | email, name, scrypt password hash, color, team (`''` = no team, `COLLATE NOCASE`) |
| `sessions` | `sid` cookie token → user, 30-day expiry |
| `presence` | `(user_id, day, status)`; status is `smart` or `off`. **No row = in office.** |

Tables are created on the first request. Columns added later are applied with `ALTER TABLE`; there is no migration tool.

### API

| Route | |
|-------|-|
| `POST /api/register` | `{ email, name, password }` (password ≥ 8 chars), sets the session cookie |
| `POST /api/login` | `{ email, password }`, sets the session cookie |
| `POST /api/logout` | |
| `GET /api/me` | current user |
| `PUT /api/me` | `{ color?, team? }` |
| `GET /api/presence?from=YYYY-MM-DD&to=YYYY-MM-DD` | `{ users, entries, maxSmart }` |
| `PUT /api/presence` | `{ day, status: "office" \| "smart" \| "off" }`, weekdays only; returns 409 with `error` when a rule refuses it |

Errors are always `{ error: string }` (messages in Italian).

## Deploy (Vercel)

Vercel functions have no persistent disk, so production uses [Turso](https://turso.tech) (hosted SQLite, same libSQL client).

1. `turso db create presenze` → get URL and token.
2. Import the GitHub repo in Vercel and set the env vars:
   - `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`
   - `ALLOWED_EMAIL_DOMAIN` (optional, e.g. `tecnocasa.it`): restricts who can sign up.

Tables are created automatically on first request.
