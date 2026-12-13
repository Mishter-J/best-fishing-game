// serve.ts — play Lantern Tide locally: `node serve.ts`, then open the printed URL.
// A plain static server for game/; the game itself needs no network and no build step.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "game");
const port = Number(process.env.PORT ?? 8080);
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
};

const server = createServer(async (req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
  const relative = normalize(urlPath === "/" ? "index.html" : urlPath.slice(1));
  if (relative.startsWith("..")) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  try {
    const bytes = await readFile(join(root, relative));
    res.writeHead(200, { "content-type": types[extname(relative)] ?? "application/octet-stream" });
    res.end(bytes);
  } catch {
    res.writeHead(404).end("Not found");
  }
});

server.listen(port, () => {
  console.log(`Lantern Tide is on the pier at http://localhost:${port}/`);
});
