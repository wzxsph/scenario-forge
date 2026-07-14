import { MAP_CATALOG, VALIDATOR_VERSION } from "./catalog.js";
import { round, toMps } from "./utils.js";

function issue(code, message, path, actual = null) {
  return { code, message, path, actual };
}

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function schemaGate(scenario) {
  const errors = [];
  if (!scenario || typeof scenario !== "object") {
    errors.push(issue("SCHEMA_ROOT", "ScenarioSpec 必须是对象。", "$"));
    return errors;
  }
  const requiredStrings = [
    ["schemaVersion", scenario.schemaVersion],
    ["scenarioId", scenario.scenarioId],
    ["templateId", scenario.templateId],
    ["map.id", scenario.map?.id],
    ["ego.id", scenario.ego?.id],
  ];
  for (const [path, value] of requiredStrings) {
    if (typeof value !== "string" || value.trim() === "") {
      errors.push(issue("SCHEMA_REQUIRED_STRING", `${path} 缺失或类型错误。`, path, value ?? null));
    }
  }
  const requiredNumbers = [
    ["map.closureStartM", scenario.map?.closureStartM],
    ["ego.initial.xM", scenario.ego?.initial?.xM],
    ["ego.initial.speedKph", scenario.ego?.initial?.speedKph],
    ["trigger.lessThanM", scenario.trigger?.lessThanM],
    ["simulation.fixedTimeStepS", scenario.simulation?.fixedTimeStepS],
    ["simulation.durationS", scenario.simulation?.durationS],
    ["simulation.seed", scenario.simulation?.seed],
  ];
  for (const [path, value] of requiredNumbers) {
    if (!isFiniteNumber(value)) {
      errors.push(issue("SCHEMA_REQUIRED_NUMBER", `${path} 缺失或不是有限数值。`, path, value ?? null));
    }
  }
  if (!Array.isArray(scenario.actors) || scenario.actors.length < 2) {
    errors.push(issue("SCHEMA_ACTORS", "场景至少需要前车和施工锥桶。", "actors"));
  }
  return errors;
}

function mapGate(scenario) {
  const errors = [];
  const catalogMap = MAP_CATALOG[scenario.map?.id];
  if (!catalogMap) {
    errors.push(issue("MAP_UNKNOWN", "地图不在批准目录中。", "map.id", scenario.map?.id ?? null));
    return errors;
  }
  if (scenario.map.laneCount !== catalogMap.laneCount) {
    errors.push(issue("MAP_LANE_COUNT", "车道数与地图目录不一致。", "map.laneCount", scenario.map.laneCount));
  }
  if (scenario.map.closureStartM < 20 || scenario.map.closureStartM >= catalogMap.lengthM - 20) {
    errors.push(issue("MAP_CLOSURE_BOUNDS", "施工封闭点超出可执行路段。", "map.closureStartM", scenario.map.closureStartM));
  }
  const laneValues = [
    ["ego.initial.laneIndex", scenario.ego?.initial?.laneIndex],
    ["ego.targetLaneIndex", scenario.ego?.targetLaneIndex],
    ...((scenario.actors ?? []).map((actor) => [`actors.${actor.id}.initial.laneIndex`, actor.initial?.laneIndex])),
  ];
  for (const [path, lane] of laneValues) {
    if (!Number.isInteger(lane) || lane < 0 || lane >= catalogMap.laneCount) {
      errors.push(issue("MAP_LANE_INVALID", `${path} 不属于地图车道。`, path, lane ?? null));
    }
  }
  return errors;
}

function overlaps(a, b) {
  return (
    Math.abs(a.initial.xM - b.initial.xM) < (a.dimensions.lengthM + b.dimensions.lengthM) / 2 &&
    Math.abs(a.initial.yM - b.initial.yM) < (a.dimensions.widthM + b.dimensions.widthM) / 2
  );
}

function physicsGate(scenario) {
  const errors = [];
  const lead = scenario.actors?.find((actor) => actor.id === "lead-vehicle");
  const egoAsActor = { initial: scenario.ego?.initial ?? {}, dimensions: scenario.ego?.dimensions ?? {} };
  if (!lead) {
    errors.push(issue("PHYSICS_LEAD_MISSING", "缺少前车，无法验证并线交互。", "actors"));
    return errors;
  }
  if (overlaps(egoAsActor, lead)) {
    errors.push(issue("PHYSICS_INITIAL_COLLISION", "自车与前车初始包围盒重叠。", "actors.lead-vehicle.initial"));
  }
  const speedLimit = scenario.map?.speedLimitKph ?? 0;
  if (scenario.ego?.initial?.speedKph <= 0 || scenario.ego.initial.speedKph > speedLimit * 1.1) {
    errors.push(issue("PHYSICS_EGO_SPEED", "自车初速度超出地图执行范围。", "ego.initial.speedKph", scenario.ego?.initial?.speedKph));
  }
  if (lead.initial.speedKph < 0 || lead.initial.speedKph > speedLimit) {
    errors.push(issue("PHYSICS_ACTOR_SPEED", "前车速度超出地图执行范围。", "actors.lead-vehicle.initial.speedKph", lead.initial.speedKph));
  }
  const distanceToClosure = scenario.map.closureStartM - scenario.ego.initial.xM;
  if (scenario.trigger.lessThanM <= 0 || scenario.trigger.lessThanM >= distanceToClosure) {
    errors.push(issue("PHYSICS_TRIGGER_RANGE", "触发距离必须位于自车和施工区之间。", "trigger.lessThanM", scenario.trigger.lessThanM));
  }
  const availableMergeTimeS = scenario.trigger.lessThanM / Math.max(toMps(scenario.ego.initial.speedKph), 0.1);
  const requiredMergeTimeS = scenario.ego.controller?.mergeDurationS ?? Infinity;
  if (availableMergeTimeS < requiredMergeTimeS * 0.92) {
    errors.push(issue(
      "PHYSICS_TRIGGER_TOO_LATE",
      "当前速度和触发距离不足以在封闭点前完成批准并线轨迹。",
      "trigger.lessThanM",
      { availableMergeTimeS: round(availableMergeTimeS, 2), requiredMergeTimeS },
    ));
  }
  const travelTimeS = distanceToClosure / Math.max(toMps(scenario.ego.initial.speedKph), 0.1);
  if (scenario.simulation.durationS < travelTimeS + 1) {
    errors.push(issue("PHYSICS_DURATION_SHORT", "仿真时长不足以观测施工区事件。", "simulation.durationS", scenario.simulation.durationS));
  }
  if (scenario.simulation.fixedTimeStepS <= 0 || scenario.simulation.fixedTimeStepS > 0.1) {
    errors.push(issue("PHYSICS_TIMESTEP", "固定时间步必须在 (0, 0.1] 秒。", "simulation.fixedTimeStepS", scenario.simulation.fixedTimeStepS));
  }
  return errors;
}

function observabilityGate(scenario) {
  const errors = [];
  const checks = [
    ["expected.collisionCountMax", scenario.expected?.collisionCountMax, (value) => Number.isInteger(value) && value >= 0],
    ["expected.minTtcS", scenario.expected?.minTtcS, (value) => isFiniteNumber(value) && value > 0],
    ["expected.maxLateralAccelMps2", scenario.expected?.maxLateralAccelMps2, (value) => isFiniteNumber(value) && value > 0],
    ["expected.mergeCompletedBeforeXM", scenario.expected?.mergeCompletedBeforeXM, (value) => isFiniteNumber(value) && value < scenario.map?.closureStartM],
  ];
  for (const [path, value, valid] of checks) {
    if (!valid(value)) {
      errors.push(issue("OBSERVABILITY_EXPECTATION", `${path} 无法被当前引擎判定。`, path, value ?? null));
    }
  }
  return errors;
}

export function validateScenario(scenario) {
  const gates = [];
  const definitions = [
    ["schema", "Schema", schemaGate],
    ["map", "地图", mapGate],
    ["physics", "物理", physicsGate],
    ["observability", "指标", observabilityGate],
  ];
  const allErrors = [];
  for (const [id, label, validate] of definitions) {
    let errors = [];
    try {
      errors = validate(scenario);
    } catch (error) {
      errors = [issue("VALIDATOR_INTERNAL", `${label}验证器无法读取输入。`, id, error.message)];
    }
    allErrors.push(...errors);
    gates.push({ id, label, status: errors.length === 0 ? "passed" : "blocked", errors });
  }
  return {
    validatorVersion: VALIDATOR_VERSION,
    valid: allErrors.length === 0,
    gates,
    errors: allErrors,
    warnings: [],
  };
}
