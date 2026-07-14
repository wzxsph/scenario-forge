import { compileWithRemoteModel, getRemoteCompilerConfig } from "../server/remote-compiler.mjs";
import { loadEnvironmentFile } from "../server/env.mjs";
import { validateScenario } from "../src/domain/validator.js";
import { runScenarioToCompletion } from "../src/domain/simulator.js";

if (process.env.SCENARIOFORGE_ENV_FILE) {
  await loadEnvironmentFile(process.env.SCENARIOFORGE_ENV_FILE);
}

const config = getRemoteCompilerConfig();
if (!config.ready) {
  throw new Error(
    "Live smoke requires server-side OPENAI_API_KEY, OPENAI_BASE_URL and OPENAI_MODEL (or SCENARIOFORGE_LLM_* aliases).",
  );
}

const intent = "测试城市主干道施工区右车道封闭：自车以 42 km/h 行驶，前车以 24 km/h 行驶，封闭点在 85 米，提前 45 米开始并线。";
const compilation = await compileWithRemoteModel(intent, { timeoutMs: 45000 });
const validation = validateScenario(compilation.scenario);
if (!validation.valid) {
  throw new Error(`Live model produced a blocked scenario: ${validation.errors.map((item) => item.code).join(", ")}`);
}
const run = runScenarioToCompletion(compilation.scenario);
console.log(JSON.stringify({
  liveLlmSmoke: "PASS",
  model: config.model,
  scenarioId: compilation.scenario.scenarioId,
  templateId: compilation.scenario.templateId,
  gates: validation.gates.map((gate) => `${gate.id}:${gate.status}`),
  outcome: run.metrics.outcome,
  traceDigest: run.traceDigest,
}, null, 2));
