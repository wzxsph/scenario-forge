import test from "node:test";
import assert from "node:assert/strict";
import { compileIntent } from "../src/domain/compiler.js";
import {
  ROAD_ORIENTATION,
  createRoadViewport,
  getVehicleHeadingRad,
  getVehicleRenderGeometry,
} from "../src/domain/rendering.js";
import { SimulationEngine } from "../src/domain/simulator.js";

const intent = "测试施工区右车道封闭：自车以 42 km/h 行驶，前车以 24 km/h 行驶，封闭点在 85 米，提前 45 米并线。";

test("road longitudinal x increases from left to right and lane 0 is above lane 1", () => {
  const { scenario } = compileIntent(intent);
  const viewport = createRoadViewport({ width: 720, height: 360, map: scenario.map });
  assert.equal(ROAD_ORIENTATION.longitudinalWorldAxis, "xM");
  assert.equal(ROAD_ORIENTATION.positiveLongitudinalDirection, "right");
  assert(viewport.worldToScreenX(100) > viewport.worldToScreenX(50));
  assert(viewport.worldToScreenY(1.8) < viewport.worldToScreenY(5.4));
});

test("vehicle marker keeps its physical 2.47:1 footprint instead of road-axis scaling", () => {
  const { scenario } = compileIntent(intent);
  const ego = {
    ...scenario.ego.dimensions,
    speedMps: scenario.ego.initial.speedKph / 3.6,
    lateralSpeedMps: 0,
  };
  for (const viewportWidth of [510, 720, 1200]) {
    const geometry = getVehicleRenderGeometry(ego, viewportWidth);
    const pixelAspectRatio = geometry.lengthPx / geometry.widthPx;
    assert(pixelAspectRatio >= 2.2 && pixelAspectRatio <= 2.6);
    assert(geometry.lengthPx > geometry.widthPx);
    assert.equal(geometry.frontScreenDirection, "right");
  }
});

test("ego remains predominantly horizontal at start, during merge, and at completion", () => {
  const { scenario } = compileIntent(intent);
  const engine = new SimulationEngine(scenario);
  const startHeading = getVehicleHeadingRad(engine.getSnapshot().state.ego);
  assert.equal(startHeading, 0);

  let mergeSnapshot = null;
  while (!engine.complete) {
    const snapshot = engine.step();
    if (snapshot.triggered && Math.abs(snapshot.state.ego.lateralSpeedMps) > 0.05) {
      mergeSnapshot = snapshot;
      break;
    }
  }
  assert(mergeSnapshot);
  const mergeHeading = getVehicleHeadingRad(mergeSnapshot.state.ego);
  assert(mergeHeading < 0, "left merge must point slightly toward the upper target lane");
  assert(Math.abs(mergeHeading) <= 0.16, "marker must stay predominantly horizontal");

  while (!engine.complete) engine.step();
  const endHeading = getVehicleHeadingRad(engine.getSnapshot().state.ego);
  assert.equal(endHeading, 0);
});
