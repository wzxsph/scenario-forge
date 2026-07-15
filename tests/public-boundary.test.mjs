import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("browser source contains the complete run control and export surface", async () => {
  const html = await readFile(new URL("../src/index.html", import.meta.url), "utf8");
  for (const id of ["run-button", "pause-button", "reset-button", "run-batch-button", "result-action-button", "simulation-canvas", "export-button"]) {
    assert.match(html, new RegExp(`id=["']${id}["']`));
  }
  assert.match(html, /道路纵向沿屏幕从左向右，车辆车头朝右/);
  assert.match(html, /REAL SEED/);
  assert.match(html, /SYNTHETIC DELTA/);
  assert.match(html, /MetaDrive/);
});

test("browser source contains no server credential variable names", async () => {
  const files = await Promise.all([
    readFile(new URL("../src/index.html", import.meta.url), "utf8"),
    readFile(new URL("../src/app.js", import.meta.url), "utf8"),
    readFile(new URL("../src/domain/compiler.js", import.meta.url), "utf8"),
  ]);
  const browserSource = files.join("\n");
  assert.doesNotMatch(browserSource, /OPENAI_API_KEY|SCENARIOFORGE_LLM_API_KEY|Bearer\s/);
});

test("source declares a server runtime marker that the static build can replace", async () => {
  const html = await readFile(new URL("../src/index.html", import.meta.url), "utf8");
  const buildScript = await readFile(new URL("../scripts/build.mjs", import.meta.url), "utf8");
  assert.match(html, /name="scenarioforge-runtime" content="node"/);
  assert.match(buildScript, /name="scenarioforge-runtime" content="static"/);
});
