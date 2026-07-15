import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { compileIntent, CompileError } from "../src/domain/compiler.js";
import { createDemoSupplyTask } from "../src/domain/supply.js";
import { loadEnvironmentFile } from "../server/env.mjs";
import { inspectAuthoritativeRunner } from "../server/metadrive-adapter.mjs";
import { assistWithMiniMaxM3, buildMockAssistantCandidate, validateAssistantCandidate } from "../server/m3-assistant.mjs";
import { compileWithRemoteModel, getRemoteCompilerConfig } from "../server/remote-compiler.mjs";

if (process.env.SCENARIOFORGE_ENV_FILE) {
  await loadEnvironmentFile(process.env.SCENARIOFORGE_ENV_FILE);
}

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const staticRoot = path.join(projectRoot, process.argv.includes("--dist") ? "dist" : "src");
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 4173);

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

function sendJson(response, status, body) {
  const content = JSON.stringify(body);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(content),
    "cache-control": "no-store",
  });
  response.end(content);
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 100_000) throw new Error("Request body too large.");
  }
  return JSON.parse(body || "{}");
}

async function serveStatic(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || host}`);
  const requestedPath = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const absolutePath = path.resolve(staticRoot, `.${requestedPath}`);
  if (!absolutePath.startsWith(`${staticRoot}${path.sep}`)) {
    sendJson(response, 403, { error: { code: "PATH_FORBIDDEN", message: "Forbidden." } });
    return;
  }
  try {
    const fileStat = await stat(absolutePath);
    if (!fileStat.isFile()) throw new Error("Not a file");
    response.writeHead(200, {
      "content-type": contentTypes[path.extname(absolutePath)] || "application/octet-stream",
      "content-length": fileStat.size,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:; font-src 'self'",
    });
    if (request.method === "HEAD") response.end();
    else createReadStream(absolutePath).pipe(response);
  } catch {
    sendJson(response, 404, { error: { code: "NOT_FOUND", message: "Not found." } });
  }
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || host}`);
  if (url.pathname === "/api/status" && request.method === "GET") {
    const configuredMode = process.env.SCENARIOFORGE_AI_MODE === "remote" ? "remote" : "mock";
    const remote = getRemoteCompilerConfig();
    sendJson(response, 200, {
      mode: configuredMode,
      ready: configuredMode === "mock" || remote.ready,
      compiler: configuredMode === "remote" ? "Remote constrained compiler" : "Deterministic Mock Compiler",
      model: configuredMode === "remote" && remote.model ? remote.model : null,
    });
    return;
  }

  if (url.pathname === "/api/compile" && request.method === "POST") {
    try {
      const body = await readJson(request);
      const mode = process.env.SCENARIOFORGE_AI_MODE === "remote" ? "remote" : "mock";
      const result = mode === "remote"
        ? await compileWithRemoteModel(body.intent)
        : compileIntent(body.intent);
      sendJson(response, 200, result);
    } catch (error) {
      const status = error instanceof CompileError ? 422 : 500;
      sendJson(response, status, {
        error: {
          code: error.code || "INTERNAL_ERROR",
          message: error.message || "Unexpected error.",
          details: error.details || null,
        },
      });
    }
    return;
  }

  if (url.pathname === "/api/runner/status" && request.method === "GET") {
    const report = await inspectAuthoritativeRunner(createDemoSupplyTask());
    sendJson(response, 200, report);
    return;
  }

  if (url.pathname === "/api/assist" && request.method === "POST") {
    try {
      const body = await readJson(request);
      const mode = process.env.SCENARIOFORGE_AI_MODE === "remote" ? "remote" : "mock";
      const candidate = mode === "remote"
        ? await assistWithMiniMaxM3(body)
        : buildMockAssistantCandidate(body);
      const validation = validateAssistantCandidate(candidate, body);
      if (!validation.valid) throw new CompileError("ASSISTANT_SCHEMA_INVALID", "AI 辅助结果未通过闭集校验。", validation.errors);
      sendJson(response, 200, { mode, model: mode === "remote" ? "MiniMax-M3" : null, candidate });
    } catch (error) {
      const status = error instanceof CompileError ? 422 : 500;
      sendJson(response, status, { error: { code: error.code || "INTERNAL_ERROR", message: error.message || "Unexpected error.", details: error.details || null } });
    }
    return;
  }

  if (["GET", "HEAD"].includes(request.method)) {
    await serveStatic(request, response);
    return;
  }
  sendJson(response, 405, { error: { code: "METHOD_NOT_ALLOWED", message: "Method not allowed." } });
});

server.listen(port, host, () => {
  const mode = process.env.SCENARIOFORGE_AI_MODE === "remote" ? "remote" : "mock";
  console.log(`ScenarioForge listening on http://${host}:${port} (${mode})`);
});
