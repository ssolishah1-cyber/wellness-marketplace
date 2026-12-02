// Serves dist-site/ like Vercel does (/app/* falls back to the app), for the
// browser tests and demo videos:  node scripts/serve-site.mjs [dir] [port]
import http from "http";
import fs from "fs";
import path from "path";

const root = path.resolve(process.argv[2] || "dist-site");
const port = Number(process.argv[3] || 5050);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json",
  ".png": "image/png", ".webmanifest": "application/manifest+json" };

http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = [p, p + ".html", path.join(p, "index.html")].map((t) => path.join(root, t))
    .find((f) => f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile())
    ?? (p.startsWith("/app") ? path.join(root, "app/index.html") : null);
  if (!file) { res.writeHead(404); return res.end("404"); }
  res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}).listen(port, () => console.log(`Serving ${root} on http://localhost:${port}`));
