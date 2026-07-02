import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_STYLES,
  buildFormattedReferenceUrl,
  fetchWithTimeout,
  findStyles,
  formatReferences,
  parseJsonBody,
  sendJson,
  sendText,
} from "./src/referenceService.js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const publicDir = join(__dirname, "public");
const port = Number(process.env.PORT || 5173);
const host = process.env.HOST || "127.0.0.1";

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

function applyCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const requestedPath = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const safePath = normalize(requestedPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(publicDir, safePath);

  if (!filePath.startsWith(publicDir)) {
    sendText(res, 403, "Forbidden");
    return;
  }

  try {
    const content = await readFile(filePath);
    res.writeHead(200, {
      "Content-Type": mimeTypes[extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(content);
  } catch {
    sendText(res, 404, "Not found");
  }
}

async function routeApi(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  applyCors(res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/styles/search") {
    const query = url.searchParams.get("q") || "";
    const styles = await findStyles(query);
    sendJson(res, 200, { styles, defaults: DEFAULT_STYLES });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/references/format") {
    const body = await parseJsonBody(req);
    const result = await formatReferences(body);
    sendJson(res, 200, result);
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/health") {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/debug/reference-url") {
    const doi = url.searchParams.get("doi") || "";
    const style = url.searchParams.get("style") || "vancouver";
    sendJson(res, 200, { url: buildFormattedReferenceUrl(doi, style, "en-US") });
    return;
  }

  sendJson(res, 404, { error: "API route not found" });
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.url?.startsWith("/api/")) {
      await routeApi(req, res);
      return;
    }
    await serveStatic(req, res);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected server error";
    sendJson(res, 500, { error: message });
  }
});

server.listen(port, host, () => {
  console.log(`DOI Reference Tool running at http://${host}:${port}`);
});

export { fetchWithTimeout };
