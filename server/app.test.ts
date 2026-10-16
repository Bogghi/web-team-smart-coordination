import { test, expect } from "bun:test";
import { createClient } from "@libsql/client";
import { handle, useDb } from "./app";

useDb(createClient({ url: ":memory:" }));

const call = (method: string, path: string, body?: object, cookie = "") =>
  handle(new Request("http://x" + path, { method, headers: { cookie }, body: body && JSON.stringify(body) }));

async function signup(name: string) {
  const r = await call("POST", "/api/register", { email: `${name}@team.it`, name, password: "password1" });
  expect(r.status).toBe(200);
  return r.headers.get("set-cookie")!.split(";")[0]!;
}

test("smart booking keeps at least one person in office", async () => {
  const a = await signup("anna"), b = await signup("bruno");
  const day = "2026-10-19"; // Monday

  expect((await call("PUT", "/api/presence", { day, status: "smart" }, a)).status).toBe(200);
  expect((await call("PUT", "/api/presence", { day, status: "smart" }, b)).status).toBe(409); // bruno is last
  expect((await call("PUT", "/api/presence", { day, status: "off" }, b)).status).toBe(200);   // absence always allowed
  expect((await call("PUT", "/api/presence", { day, status: "office" }, a)).status).toBe(200);
  expect((await call("PUT", "/api/presence", { day: "2026-10-18", status: "smart" }, a)).status).toBe(400); // Sunday

  const res = await (await call("GET", `/api/presence?__path=presence&from=${day}&to=${day}`, undefined, a)).json();
  expect(res.entries).toEqual([{ user_id: 2, day, status: "off" }]);
});

test("auth", async () => {
  expect((await call("GET", "/api/me")).status).toBe(401);
  expect((await call("POST", "/api/login", { email: "anna@team.it", password: "wrong" })).status).toBe(401);
  const r = await call("POST", "/api/login", { email: "ANNA@team.it", password: "password1" });
  const me = await (await call("GET", "/api/me", undefined, r.headers.get("set-cookie")!.split(";")[0])).json();
  expect(me.name).toBe("anna");
});

test("max 10 smart days per month", async () => {
  const a = (await call("POST", "/api/login", { email: "anna@team.it", password: "password1" })).headers.get("set-cookie")!.split(";")[0]!;
  const nov = ["02", "03", "04", "05", "06", "09", "10", "11", "12", "13", "16"].map((d) => `2026-11-${d}`);
  for (const day of nov.slice(0, 10)) expect((await call("PUT", "/api/presence", { day, status: "smart" }, a)).status).toBe(200);

  const r = await call("PUT", "/api/presence", { day: nov[10], status: "smart" }, a);
  expect(r.status).toBe(409);
  expect((await r.json()).error).toContain("10 giorni");
  expect((await call("PUT", "/api/presence", { day: nov[9], status: "smart" }, a)).status).toBe(200);           // re-saving a booked day is fine
  expect((await call("PUT", "/api/presence", { day: "2026-12-01", status: "smart" }, a)).status).toBe(200);     // new month, new quota
  expect((await call("PUT", "/api/presence", { day: nov[0], status: "office" }, a)).status).toBe(200);
  expect((await call("PUT", "/api/presence", { day: nov[10], status: "smart" }, a)).status).toBe(200);         // freed a slot
});

test("user color: default cyan, changeable, validated", async () => {
  const a = (await call("POST", "/api/login", { email: "anna@team.it", password: "password1" })).headers.get("set-cookie")!.split(";")[0]!;
  const colorOf = async () => (await (await call("GET", "/api/presence?from=x&to=x", undefined, a)).json()).users.find((u: any) => u.name === "anna").color;
  expect(await colorOf()).toBe("cyan");
  expect((await call("PUT", "/api/me", { color: "magenta" }, a)).status).toBe(200);
  expect(await colorOf()).toBe("magenta");
  expect((await call("PUT", "/api/me", { color: "red" }, a)).status).toBe(400);
});

test("at least one person per team stays in office", async () => {
  useDb(createClient({ url: ":memory:" }));
  const [c, d, e, f] = await Promise.all(["carla", "dario", "elena", "fabio"].map(signup));
  for (const [cookie, team] of [[c, "Web"], [d, " Web "], [e, "Mobile"], [f, "mobile"]] as const) // trimmed, case-insensitive
    expect((await call("PUT", "/api/me", { team }, cookie)).status).toBe(200);
  const day = "2026-10-19";
  const smart = (cookie: string) => call("PUT", "/api/presence", { day, status: "smart" }, cookie).then((r) => r.status);

  expect(await smart(c)).toBe(200);
  expect(await smart(d)).toBe(409); // last of Web, even though Mobile is all in office
  expect(await smart(e)).toBe(200);
  expect(await smart(f)).toBe(409);
  expect((await call("PUT", "/api/me", { team: "Mobile" }, d)).status).toBe(200); // join the other team
  expect(await smart(d)).toBe(200); // fabio covers Mobile
  expect(await smart(f)).toBe(409);
  expect((await call("PUT", "/api/me", { team: "x".repeat(41) }, d)).status).toBe(400);
});

test("color column is added to a pre-existing users table", async () => {
  const old = createClient({ url: ":memory:" });
  await old.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, pw TEXT NOT NULL)");
  await old.execute("INSERT INTO users (email, name, pw) VALUES ('old@team.it', 'old', 'x:y')");
  useDb(old);
  await call("GET", "/api/me"); // triggers init
  await call("GET", "/api/me"); // second init must not fail on the existing column
  useDb(old);
  expect((await call("GET", "/api/me")).status).toBe(401);
  expect((await old.execute("SELECT color FROM users")).rows[0]!.color).toBe("cyan");
  expect((await old.execute("SELECT team FROM users")).rows[0]!.team).toBe("");
});
