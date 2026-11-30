import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, isAbsolute, relative, resolve } from "node:path";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".geojson": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff2": "font/woff2",
  ".wav": "audio/wav",
  ".txt": "text/plain; charset=utf-8",
};

export async function startStaticServer(rootDir, port = 0) {
  const root = resolve(rootDir);
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
      if (urlPath === "/favicon.ico") {
        res.writeHead(204).end();
        return;
      }
      const route = urlPath === "/" ? "/index.html" : urlPath;
      const target = resolve(root, "." + route);
      const rel = relative(root, target);
      if (rel.startsWith("..") || isAbsolute(rel)) {
        res.writeHead(403).end("Forbidden");
        return;
      }
      const buf = await readFile(target);
      res.writeHead(200, {
        "Content-Type": MIME[extname(target).toLowerCase()] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      res.end(buf);
    } catch {
      res.writeHead(404).end("Not found");
    }
  });

  await new Promise((ready, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", ready);
  });

  return {
    server,
    port: server.address().port,
    close: () => new Promise((r) => server.close(() => r())),
  };
}

// Run standalone via `npm run dev`
if (process.argv[1] && process.argv[1].endsWith("devServer.mjs")) {
  const port = Number(process.env.PORT || 4173);
  const srv = await startStaticServer(process.cwd(), port);
  console.log(`Suzhou One Glance dev server listening at http://127.0.0.1:${srv.port}/index.html`);
}
