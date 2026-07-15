import test from "node:test";
import assert from "node:assert/strict";
import {
  CompileError,
  classifyMockIntent,
  compileIntent,
  validateSelection,
} from "../src/domain/compiler.js";
import { stableStringify } from "../src/domain/utils.js";

const baseline = "测试城市主干道施工区右车道封闭：自车以 42 km/h 行驶，前车以 24 km/h 行驶，封闭点在 85 米，提前 45 米开始并线。";

test("deterministic mock returns the same ScenarioSpec for the same intent", () => {
  const first = compileIntent(baseline);
  const second = compileIntent(baseline);
  assert.equal(stableStringify(first), stableStringify(second));
  assert.equal(first.scenario.source.compiler.mode, "mock");
  assert.equal(first.toolPlan.length, 10);
});

test("mock compiler extracts explicit bounded speeds and distances", () => {
  const selection = classifyMockIntent(
    "施工区车道收窄：自车以 48 km/h 行驶，前车以 16 km/h 行驶，施工区起点在 100 米，提前 52 米并线。",
  );
  assert.deepEqual(selection.parameters, {
    egoSpeedKph: 48,
    leadSpeedKph: 16,
    closureStartM: 100,
    triggerDistanceM: 52,
  });
});

test("unsupported scenario families are rejected instead of fabricated", () => {
  assert.throws(
    () => compileIntent("测试无保护左转时对向车辆的交互。"),
    (error) => error instanceof CompileError && error.code === "UNSUPPORTED_INTENT",
  );
});

test("out-of-range values are rejected without silent clamping", () => {
  assert.throws(
    () => compileIntent("施工区并线：自车以 90 km/h 行驶，前车以 20 km/h 行驶。"),
    (error) => error instanceof CompileError && error.code === "PARAMETER_OUT_OF_RANGE",
  );
});

test("remote selection contract rejects unknown templates and missing values", () => {
  assert.throws(
    () => validateSelection({ templateId: "free_form", parameters: {} }),
    (error) => error.code === "TEMPLATE_NOT_ALLOWED",
  );
  assert.throws(
    () => validateSelection({ templateId: "work_zone_lane_merge_v1", parameters: { egoSpeedKph: 42 } }),
    (error) => error.code === "PARAMETER_OUT_OF_RANGE",
  );
  assert.throws(
    () => validateSelection({
      templateId: "work_zone_lane_merge_v1",
      parameters: { egoSpeedKph: 42, leadSpeedKph: 24, closureStartM: 85, triggerDistanceM: 45 },
      outcome: "PASSED",
    }),
    (error) => error.code === "REMOTE_SCHEMA_CLOSED",
  );
});
