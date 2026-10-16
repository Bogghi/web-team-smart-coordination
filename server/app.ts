import { createClient, type Client } from "@libsql/client";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

// Local dev: SQLite file. Vercel: point TURSO_DATABASE_URL at a Turso (hosted SQLite) db,
// since the serverless filesystem is ephemeral.
export let db: Client = createClient({
  url: process.env.TURSO_DATABASE_URL ?? "file:local.db",
  authToken: process.env.TURSO_AUTH_TOKEN,
});
export const useDb = (c: Client) => { db = c; ready = undefined; };

export const COLORS = ["cyan", "magenta", "yellow"];

// Columns added after launch: ALTER is the only way to reach existing DBs. SQLite has no ADD COLUMN IF NOT EXISTS.
const addColumn = (def: string) => db.execute(`ALTER TABLE users ADD COLUMN ${def}`)
  .catch((e) => { if (!String(e).includes("duplicate column")) throw e; });

let ready: Promise<unknown> | undefined;
const init = () => (ready ??= db.batch([
  `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, pw TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL)`,
  // No row = in office (default). Only deviations are stored.
  `CREATE TABLE IF NOT EXISTS presence (user_id INTEGER NOT NULL REFERENCES users(id), day TEXT NOT NULL,
     status TEXT NOT NULL CHECK (status IN ('smart','off')), PRIMARY KEY (user_id, day))`,
], "write")
  .then(() => addColumn(`color TEXT NOT NULL DEFAULT 'cyan' CHECK (color IN (${COLORS.map((c) => `'${c}'`)}))`))
  // Self-declared, no teams table: a team exists while someone has its name. '' = no team (also a group).
  .then(() => addColumn(`team TEXT NOT NULL DEFAULT '' COLLATE NOCASE`)));

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...headers } });
const err = (msg: string, status = 400) => json({ error: msg }, status);

const hash = (pw: string) => {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pw, salt, 64).toString("hex")}`;
};
const verify = (pw: string, stored: string) => {
  const [salt, key] = stored.split(":");
  return timingSafeEqual(Buffer.from(key!, "hex"), scryptSync(pw, salt!, 64));
};

const SESSION_DAYS = 30;
async function startSession(userId: number) {
  const token = randomBytes(32).toString("hex");
  await db.execute({ sql: "INSERT INTO sessions VALUES (?, ?, ?)", args: [token, userId, Date.now() + SESSION_DAYS * 864e5] });
  return { "set-cookie": `sid=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}` };
}

async function currentUser(req: Request) {
  const token = req.headers.get("cookie")?.match(/(?:^|;\s*)sid=([a-f0-9]+)/)?.[1];
  if (!token) return null;
  const r = await db.execute({
    sql: "SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ?",
    args: [token, Date.now()],
  });
  return r.rows[0] ? { id: Number(r.rows[0].id), email: String(r.rows[0].email), name: String(r.rows[0].name), token } : null;
}

const isWeekday = (day: string) => {
  const d = new Date(day + "T00:00:00Z");
  return !isNaN(+d) && d.toISOString().slice(0, 10) === day && d.getUTCDay() % 6 !== 0;
};

export const MAX_SMART_PER_MONTH = 10;
// Other smart days of the same user in the same calendar month as ?2.
const smartUsedInMonth = `(SELECT COUNT(*) FROM presence WHERE user_id = ?1 AND status = 'smart'
  AND substr(day, 1, 7) = substr(?2, 1, 7) AND day != ?2)`;

/**
 * Sets a user's status for a day; returns an error message or null.
 * Smart is refused if nobody else from the user's team would be in the office or the monthly limit is reached.
 */
export async function setPresence(userId: number, day: string, status: string): Promise<string | null> {
  if (status === "office") {
    await db.execute({ sql: "DELETE FROM presence WHERE user_id = ? AND day = ?", args: [userId, day] });
    return null;
  }
  // Single statement => check and write are atomic, no race between two people booking the last slot.
  const allowed = status === "smart"
    ? `(SELECT COUNT(*) FROM users u WHERE u.id != ?1 AND u.team = (SELECT team FROM users WHERE id = ?1) AND NOT EXISTS
         (SELECT 1 FROM presence p WHERE p.user_id = u.id AND p.day = ?2)) >= 1
       AND ${smartUsedInMonth} < ${MAX_SMART_PER_MONTH}`
    : "1";
  const r = await db.execute({
    sql: `INSERT INTO presence (user_id, day, status) SELECT ?1, ?2, ?3 WHERE ${allowed}
          ON CONFLICT (user_id, day) DO UPDATE SET status = excluded.status`,
    args: [userId, day, status],
  });
  if (r.rowsAffected > 0) return null;
  const used = await db.execute({ sql: `SELECT ${smartUsedInMonth} AS n`, args: [userId, day] });
  return Number(used.rows[0]!.n) >= MAX_SMART_PER_MONTH
    ? `Hai già usato tutti i ${MAX_SMART_PER_MONTH} giorni di smart del mese`
    : "Giorno non prenotabile: saresti l'ultimo del tuo team in ufficio";
}

export async function handle(req: Request): Promise<Response> {
  await init();
  const url = new URL(req.url);
  // __path comes from the vercel.json rewrite; in local dev the real pathname is used.
  const path = url.searchParams.has("__path") ? "/api/" + url.searchParams.get("__path") : url.pathname;
  const route = `${req.method} ${path.replace(/\/$/, "")}`;
  const body = req.method === "GET" ? {} : await req.json().catch(() => ({}));

  if (route === "POST /api/register") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const name = String(body.name ?? "").trim();
    const password = String(body.password ?? "");
    if (!/^[^@\s]+@[^@\s]+$/.test(email) || !name || password.length < 8)
      return err("Email valida, nome e password di almeno 8 caratteri richiesti");
    const domain = process.env.ALLOWED_EMAIL_DOMAIN;
    if (domain && !email.endsWith("@" + domain)) return err(`Solo email @${domain}`, 403);
    const r = await db.execute({
      sql: "INSERT INTO users (email, name, pw) VALUES (?, ?, ?) ON CONFLICT DO NOTHING RETURNING id",
      args: [email, name, hash(password)],
    });
    if (!r.rows[0]) return err("Email già registrata", 409);
    return json({ ok: true }, 200, await startSession(Number(r.rows[0].id)));
  }

  if (route === "POST /api/login") {
    const r = await db.execute({ sql: "SELECT id, pw FROM users WHERE email = ?", args: [String(body.email ?? "").trim().toLowerCase()] });
    const u = r.rows[0];
    if (!u || !verify(String(body.password ?? ""), String(u.pw))) return err("Credenziali non valide", 401);
    return json({ ok: true }, 200, await startSession(Number(u.id)));
  }

  const user = await currentUser(req);
  if (!user) return err("Non autenticato", 401);

  if (route === "GET /api/me") return json({ id: user.id, email: user.email, name: user.name });

  if (route === "PUT /api/me") {
    if (body.color !== undefined && !COLORS.includes(body.color)) return err("Colore non valido");
    const team = body.team === undefined ? null : String(body.team).trim();
    if (team && team.length > 40) return err("Nome team troppo lungo");
    await db.execute({
      sql: "UPDATE users SET color = coalesce(?, color), team = coalesce(?, team) WHERE id = ?",
      args: [body.color ?? null, team, user.id],
    });
    return json({ ok: true });
  }

  if (route === "POST /api/logout") {
    await db.execute({ sql: "DELETE FROM sessions WHERE token = ?", args: [user.token] });
    return json({ ok: true }, 200, { "set-cookie": "sid=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0" });
  }

  if (route === "GET /api/presence") {
    const from = url.searchParams.get("from") ?? "", to = url.searchParams.get("to") ?? "";
    const [users, entries] = await db.batch([
      "SELECT id, name, color, team FROM users ORDER BY name",
      { sql: "SELECT user_id, day, status FROM presence WHERE day BETWEEN ? AND ?", args: [from, to] },
    ], "read");
    return json({ users: users!.rows, entries: entries!.rows, maxSmart: MAX_SMART_PER_MONTH });
  }

  if (route === "PUT /api/presence") {
    const day = String(body.day ?? ""), status = String(body.status ?? "");
    if (!isWeekday(day)) return err("Giorno non valido (solo lun-ven)");
    if (!["office", "smart", "off"].includes(status)) return err("Stato non valido");
    const refused = await setPresence(user.id, day, status);
    if (refused) return err(refused, 409);
    return json({ ok: true });
  }

  return err("Not found", 404);
}
