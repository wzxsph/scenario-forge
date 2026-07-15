import test from "node:test";
import assert from "node:assert/strict";
import { buildScenarioArtifact } from "../src/domain/artifact.js";
import { compileIntent } from "../src/domain/compiler.js";
import { toScenarioDsl } from "../src/domain/dsl.js";
import { runScenarioToCompletion } from "../src/domain/simulator.js";
import { validateScenario } from "../src/domain/validator.js";

const intent = "测试施工区右车道封闭：自车以 42 km/h 行驶，前车以 24 km/h 行驶，封闭点在 85 米，提前 45 米并线。";

function fixture() {
  const { scenario } = compileIntent(intent);
  return {
    scenario,
    dsl: toScenarioDsl(scenario),
    validation: validateScenario(scenario),
    run: runScenarioToCompletion(scenario),
  };
}

test("artifact binds scenario, validator, engine, metrics and trace", () => {
  const artifact = buildScenarioArtifact(fixture());
  assert.match(artifact.artifactId, /^SFA-[A-F0-9]{8}$/);
  assert.equal(artifact.validation.valid, true);
  assert.equal(artifact.product.version, "2.0.0");
  assert.equal(artifact.run.metrics.outcome, "PASSED");
  assert.equal(artifact.disclosure.safetyClaimAllowed, false);
  assert.equal(typeof artifact.run.traceDigest, "string");
});

test("artifact id is stable for identical inputs", () => {
  assert.equal(buildScenarioArtifact(fixture()).artifactId, buildScenarioArtifact(fixture()).artifactId);
});

test("blocked or incomplete runs cannot be exported", () => {
  const input = fixture();
  assert.throws(() => buildScenarioArtifact({ ...input, validation: { valid: false } }));
  assert.throws(() => buildScenarioArtifact({ ...input, run: null }));
});
