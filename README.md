# Presenze Ufficio

Team calendar for coordinating smart-working days so that at least one person is always in the office.

- Default status for every weekday is **office**. Users mark **smart** or **absent**.
- **Smart** is refused when you would be the last person left in the office (checked atomically in SQL).
- Desktop: month grid with chips and a side panel. Mobile: Google-Calendar-style month grid with dots and a day agenda below.

Stack: Bun · Vue 3 · Tailwind CSS v4 · SQLite (libSQL) · Vercel.

## Development

```sh
bun install
bun run dev    # http://localhost:5173 — API served by the same Vite process, data in ./local.db
bun test
```

## Deploy (Vercel)

Vercel functions have no persistent disk, so production uses [Turso](https://turso.tech) (hosted SQLite, same libSQL client).

1. `turso db create presenze` → get URL and token.
2. Import the GitHub repo in Vercel and set the env vars:
   - `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`
   - `ALLOWED_EMAIL_DOMAIN` (optional, e.g. `tecnocasa.it`): restricts who can sign up.

Tables are created automatically on first request.
