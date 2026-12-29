// Serves a folder the way Netlify does, with the headers from its _headers file.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const [folder, port] = process.argv.slice(2);
const KINDS = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
const rules = [];
for (const line of (await readFile(join(folder, "_headers"), "utf8")).split("\n")) {
  if (line.startsWith("/")) rules.push([line, []]);
  else if (line) rules.at(-1)[1].push(line.trim().split(/:\s*(.*)/s));
}

createServer(async (request, response) => {
  const path = normalize(new URL(request.url, "http://x").pathname);
  const file = path === "/" ? "/index.html" : path;
  try {
    const body = await readFile(join(folder, file));
    response.setHeader("Content-Type", KINDS[extname(file)] ?? "application/octet-stream");
    for (const [where, headers] of rules) {
      if (where === "/*" || where === path) for (const [name, value] of headers) response.setHeader(name, value);
    }
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(Number(port), "127.0.0.1");
