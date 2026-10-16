export async function api<T = any>(path: string, method = "GET", body?: object): Promise<T> {
  const r = await fetch("/api/" + path, {
    method,
    headers: body ? { "content-type": "application/json" } : {},
    body: body && JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({ error: `Errore del server (${r.status})` }));
  if (!r.ok) throw new Error(data.error ?? r.statusText);
  return data;
}
