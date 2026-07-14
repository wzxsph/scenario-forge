import test from "node:test";
import assert from "node:assert/strict";
import { compileIntent } from "../src/domain/compiler.js";
import { deepClone } from "../src/domain/utils.js";
import { validateScenario } from "../src/domain/validator.js";

const intent = "测试施工区右车道封闭：自车以 42 km/h 行驶，前车以 24 km/h 行驶，封闭点在 85 米，提前 45 米并线。";

function scenario() {
  return deepClone(compileIntent(intent).scenario);
}

test("approved baseline passes all four deterministic gates", () => {
  const report = validateScenario(scenario());
  assert.equal(report.valid, true);
  assert.deepEqual(report.gates.map((gate) => gate.status), ["passed", "passed", "passed", "passed"]);
});

test("unknown map is blocked by the map gate", () => {
  const input = scenario();
  input.map.id = "invented-map";
  const report = validateScenario(input);
  assert.equal(report.valid, false);
  assert(report.errors.some((error) => error.code === "MAP_UNKNOWN"));
});

test("late trigger is blocked by deterministic reachability check", () => {
  const input = scenario();
  input.trigger.lessThanM = 20;
  const report = validateScenario(input);
  assert.equal(report.valid, false);
  assert(report.errors.some((error) => error.code === "PHYSICS_TRIGGER_TOO_LATE"));
});

test("initial overlap is blocked instead of left to the simulation", () => {
  const input = scenario();
  const lead = input.actors.find((actor) => actor.id === "lead-vehicle");
  lead.initial.xM = input.ego.initial.xM + 1;
  lead.initial.yM = input.ego.initial.yM;
  lead.initial.laneIndex = input.ego.initial.laneIndex;
  const report = validateScenario(input);
  assert.equal(report.valid, false);
  assert(report.errors.some((error) => error.code === "PHYSICS_INITIAL_COLLISION"));
});

test("missing expectation is blocked by observability gate", () => {
  const input = scenario();
  delete input.expected.minTtcS;
  const report = validateScenario(input);
  assert.equal(report.valid, false);
  assert(report.errors.some((error) => error.path === "expected.minTtcS"));
});
