export const PRODUCT_VERSION = "2.0.0";
export const SCHEMA_VERSION = "scenario-spec/1.0";
export const VALIDATOR_VERSION = "scenario-validator/1.0.0";
export const ENGINE_VERSION = "scenarioforge-2d/1.0.0";
export const DSL_VERSION = "ScenarioSpec DSL 1.0";

export const TEMPLATE_ID = "work_zone_lane_merge_v1";

export const MAP_CATALOG = Object.freeze({
  "urban-arterial-straight-v1": Object.freeze({
    id: "urban-arterial-straight-v1",
    label: "城市主干道 · 双车道直线段",
    roadType: "urban_arterial",
    laneCount: 2,
    laneWidthM: 3.6,
    lengthM: 180,
    speedLimitKph: 50,
    supportedManeuvers: ["merge_left"],
  }),
});

export const APPROVED_POLICY = Object.freeze({
  id: "work-zone-merge-policy/1.0",
  expected: Object.freeze({
    collisionCountMax: 0,
    minTtcS: 1.5,
    maxLateralAccelMps2: 3,
    completionMarginM: 3,
  }),
  controller: Object.freeze({
    desiredSpeedKph: 38,
    maxAccelMps2: 2.2,
    maxDecelMps2: 4.5,
    mergeDurationS: 3.6,
  }),
});

export const PARAMETER_BOUNDS = Object.freeze({
  egoSpeedKph: Object.freeze({ min: 30, max: 50, default: 42, unit: "km/h" }),
  leadSpeedKph: Object.freeze({ min: 10, max: 35, default: 24, unit: "km/h" }),
  closureStartM: Object.freeze({ min: 70, max: 110, default: 85, unit: "m" }),
  triggerDistanceM: Object.freeze({ min: 35, max: 55, default: 45, unit: "m" }),
});

export const COVERAGE_VARIANTS = Object.freeze([
  Object.freeze({ id: "baseline", egoSpeedKph: 42, leadSpeedKph: 24, closureStartM: 85, triggerDistanceM: 45, coneSpacingM: 4, targetGapM: 27 }),
  Object.freeze({ id: "closure-near", egoSpeedKph: 42, leadSpeedKph: 24, closureStartM: 70, triggerDistanceM: 45, coneSpacingM: 4, targetGapM: 27 }),
  Object.freeze({ id: "closure-far", egoSpeedKph: 42, leadSpeedKph: 24, closureStartM: 110, triggerDistanceM: 45, coneSpacingM: 4, targetGapM: 27 }),
  Object.freeze({ id: "cone-spacing-tight", egoSpeedKph: 42, leadSpeedKph: 24, closureStartM: 85, triggerDistanceM: 45, coneSpacingM: 3, targetGapM: 27 }),
  Object.freeze({ id: "target-gap-near", egoSpeedKph: 42, leadSpeedKph: 24, closureStartM: 85, triggerDistanceM: 45, coneSpacingM: 4, targetGapM: 20 }),
  Object.freeze({ id: "target-gap-far", egoSpeedKph: 42, leadSpeedKph: 24, closureStartM: 85, triggerDistanceM: 45, coneSpacingM: 4, targetGapM: 35 }),
]);

export function laneCenter(map, laneIndex) {
  return (laneIndex + 0.5) * map.laneWidthM;
}
