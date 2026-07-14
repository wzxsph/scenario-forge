import { DSL_VERSION } from "./catalog.js";

function n(value, unit = "") {
  return `${Number(value).toFixed(Number.isInteger(value) ? 0 : 1)}${unit}`;
}

export function toScenarioDsl(scenario) {
  const lead = scenario.actors.find((actor) => actor.id === "lead-vehicle");
  return `// ${DSL_VERSION}\nscenario "${scenario.scenarioId}" {\n  template "${scenario.templateId}"\n  map "${scenario.map.id}" { lanes: ${scenario.map.laneCount} }\n\n  ego {\n    lane: ${scenario.ego.initial.laneIndex}\n    speed: ${n(scenario.ego.initial.speedKph, "km/h")}\n    maneuver: merge_left -> lane ${scenario.ego.targetLaneIndex}\n  }\n\n  actor "${lead.id}" {\n    type: passenger_car\n    lane: ${lead.initial.laneIndex}\n    x: ${n(lead.initial.xM, "m")}\n    speed: ${n(lead.initial.speedKph, "km/h")}\n  }\n\n  closure {\n    lane: ${scenario.map.closedLane}\n    starts_at: ${n(scenario.map.closureStartM, "m")}\n    trigger_distance: ${n(scenario.trigger.lessThanM, "m")}\n  }\n\n  expect {\n    collisions <= ${scenario.expected.collisionCountMax}\n    min_ttc >= ${n(scenario.expected.minTtcS, "s")}\n    max_lateral_accel <= ${n(scenario.expected.maxLateralAccelMps2, "m/s2")}\n    merge_complete_before <= ${n(scenario.expected.mergeCompletedBeforeXM, "m")}\n  }\n\n  execute {\n    engine: "${scenario.simulation.engine}"\n    fixed_step: ${n(scenario.simulation.fixedTimeStepS, "s")}\n    duration: ${n(scenario.simulation.durationS, "s")}\n    seed: ${scenario.simulation.seed}\n  }\n}`;
}
