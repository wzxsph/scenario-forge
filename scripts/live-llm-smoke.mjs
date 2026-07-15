import { compileWithRemoteModel, getRemoteCompilerConfig } from "../server/remote-compiler.mjs";
import { assistWithMiniMaxM3 } from "../server/m3-assistant.mjs";
import { loadEnvironmentFile } from "../server/env.mjs";
import { validateScenario } from "../src/domain/validator.js";
import { runScenarioToCompletion } from "../src/domain/simulator.js";

if (process.env.SCENARIOFORGE_ENV_FILE) {
  await loadEnvironmentFile(process.env.SCENARIOFORGE_ENV_FILE);
}

const config = getRemoteCompilerConfig();
if (!config.ready) {
  throw new Error(
    "Live smoke requires server-side OPENAI_API_KEY and OPENAI_BASE_URL with MiniMax-M3 selected (or SCENARIOFORGE_LLM_* aliases).",
  );
}

const intent = "测试城市主干道施工区右车道封闭：自车以 42 km/h 行驶，前车以 24 km/h 行驶，封闭点在 85 米，提前 45 米开始并线。";
const compilation = await compileWithRemoteModel(intent, { timeoutMs: 45000 });
const validation = validateScenario(compilation.scenario);
if (!validation.valid) {
  throw new Error(`Live model produced a blocked scenario: ${validation.errors.map((item) => item.code).join(", ")}`);
}
const run = runScenarioToCompletion(compilation.scenario);
const clustering = await assistWithMiniMaxM3({
  operation: "CLUSTER_FAILURES",
  failures: [
    { id: "TASK-SF-WZ-001-01", code: "TTC_BELOW_LIMIT" },
    { id: "TASK-SF-WZ-001-02", code: "TTC_BELOW_LIMIT" },
    { id: "TASK-SF-WZ-001-03", code: "MERGE_INCOMPLETE" },
  ],
}, { timeoutMs: 45000 });
console.log(JSON.stringify({
  liveLlmSmoke: "PASS",
  model: config.model,
  scenarioId: compilation.scenario.scenarioId,
  templateId: compilation.scenario.templateId,
  gates: validation.gates.map((gate) => `${gate.id}:${gate.status}`),
  browserPrecheckOutcome: run.metrics.outcome,
  evaluationClaim: "NOT_PNC_PASS",
  closedSchemaClustering: "PASS",
  failureClusters: clustering.clusters.length,
  traceDigest: run.traceDigest,
}, null, 2));
