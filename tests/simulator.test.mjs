import test from "node:test";
import assert from "node:assert/strict";
import { compileIntent } from "../src/domain/compiler.js";
import { SimulationEngine, runScenarioToCompletion } from "../src/domain/simulator.js";
import { deepClone } from "../src/domain/utils.js";

const intent = "测试施工区右车道封闭：自车以 42 km/h 行驶，前车以 24 km/h 行驶，封闭点在 85 米，提前 45 米并线。";

test("baseline executes to a passing outcome with real metrics", () => {
  const { scenario } = compileIntent(intent);
  const run = runScenarioToCompletion(scenario);
  assert.equal(run.metrics.outcome, "PASSED");
  assert.equal(run.metrics.collisionCount, 0);
  assert(run.metrics.minTtcS >= scenario.expected.minTtcS);
  assert(run.metrics.maxLateralAccelMps2 <= scenario.expected.maxLateralAccelMps2);
  assert.equal(run.metrics.mergeCompleted, true);
  assert.equal(run.metrics.coverage.decisionCoveragePercent, 100);
  assert(run.events.some((event) => event.type === "MERGE_COMPLETED"));
});

test("fixed-step simulation is reproducible", () => {
  const { scenario } = compileIntent(intent);
  const first = runScenarioToCompletion(scenario);
  const second = runScenarioToCompletion(scenario);
  assert.equal(first.traceDigest, second.traceDigest);
  assert.deepEqual(first.metrics, second.metrics);
  assert.deepEqual(first.events, second.events);
});

test("engine can pause between steps without changing deterministic result", () => {
  const { scenario } = compileIntent(intent);
  const engine = new SimulationEngine(scenario);
  for (let index = 0; index < 40; index += 1) engine.step();
  const paused = engine.getSnapshot();
  assert.equal(paused.timeS, 2);
  assert.equal(paused.complete, false);
  while (!engine.complete) engine.step();
  const resumed = engine.getRunResult();
  const uninterrupted = runScenarioToCompletion(scenario);
  assert.equal(resumed.traceDigest, uninterrupted.traceDigest);
});

test("evaluator returns FAILED when a locked expectation is not met", () => {
  const input = deepClone(compileIntent(intent).scenario);
  input.expected.minTtcS = 3;
  const run = runScenarioToCompletion(input);
  assert.equal(run.metrics.outcome, "FAILED");
  assert.equal(run.metrics.assertions.find((item) => item.id === "ttc").passed, false);
});
