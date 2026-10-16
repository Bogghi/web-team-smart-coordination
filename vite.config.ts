import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import { handle } from "./server/app";

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    {
      // Dev only: serve /api with the same handler Vercel uses in production.
      name: "dev-api",
      configureServer(server) {
        server.middlewares.use("/api", async (req, res) => {
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c);
          const r = await handle(new Request("http://localhost" + req.originalUrl, {
            method: req.method,
            headers: req.headers as Record<string, string>,
            body: chunks.length ? Buffer.concat(chunks) : undefined,
          }));
          res.statusCode = r.status;
          r.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(await r.text());
        });
      },
    },
  ],
});
