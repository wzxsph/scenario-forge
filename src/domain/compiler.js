import {
  APPROVED_POLICY,
  COVERAGE_VARIANTS,
  MAP_CATALOG,
  PARAMETER_BOUNDS,
  SCHEMA_VERSION,
  TEMPLATE_ID,
  laneCenter,
} from "./catalog.js";
import { clamp, hashObject, round } from "./utils.js";

export class CompileError extends Error {
  constructor(code, message, details = null) {
    super(message);
    this.name = "CompileError";
    this.code = code;
    this.details = details;
  }
}

function readNumber(text, expressions, fallback) {
  for (const expression of expressions) {
    const match = text.match(expression);
    if (match) return Number(match[1]);
  }
  return fallback;
}

function boundedParameter(name, value) {
  const bounds = PARAMETER_BOUNDS[name];
  if (!Number.isFinite(value)) return bounds.default;
  if (value < bounds.min || value > bounds.max) {
    throw new CompileError("PARAMETER_OUT_OF_RANGE", `${name} 超出批准范围。`, {
      name,
      min: bounds.min,
      max: bounds.max,
      received: value,
    });
  }
  return round(clamp(value, bounds.min, bounds.max), 2);
}

export function classifyMockIntent(intent) {
  const normalized = String(intent ?? "").trim();
  if (normalized.length < 8) {
    throw new CompileError("INTENT_TOO_SHORT", "请描述道路、施工封闭和自车并线目标。", {
      minimumCharacters: 8,
    });
  }

  const supported = /(施工|锥桶|车道.{0,4}(封闭|收窄)|并线|汇入)/i.test(normalized);
  if (!supported) {
    throw new CompileError(
      "UNSUPPORTED_INTENT",
      "v1.0 仅支持城市主干道施工区右车道收窄并线。",
      { supportedTemplateIds: [TEMPLATE_ID] },
    );
  }

  const egoSpeedKph = readNumber(
    normalized,
    [
      /自车(?:以|速度为|速度)?\s*(\d+(?:\.\d+)?)\s*(?:km\/?h|公里\/小时)/i,
      /(?:初始|入口)速度\s*(\d+(?:\.\d+)?)\s*(?:km\/?h|公里\/小时)/i,
    ],
    PARAMETER_BOUNDS.egoSpeedKph.default,
  );
  const leadSpeedKph = readNumber(
    normalized,
    [/前车(?:以|速度为|速度)?\s*(\d+(?:\.\d+)?)\s*(?:km\/?h|公里\/小时)/i],
    PARAMETER_BOUNDS.leadSpeedKph.default,
  );
  const closureStartM = readNumber(
    normalized,
    [/(?:封闭点|施工区起点|锥桶起点)(?:位于|在)?\s*(\d+(?:\.\d+)?)\s*(?:m|米)/i],
    PARAMETER_BOUNDS.closureStartM.default,
  );
  const triggerDistanceM = readNumber(
    normalized,
    [/(?:提前|触发距离(?:为)?|距离封闭点)\s*(\d+(?:\.\d+)?)\s*(?:m|米)/i],
    PARAMETER_BOUNDS.triggerDistanceM.default,
  );

  return {
    templateId: TEMPLATE_ID,
    parameters: {
      egoSpeedKph: boundedParameter("egoSpeedKph", egoSpeedKph),
      leadSpeedKph: boundedParameter("leadSpeedKph", leadSpeedKph),
      closureStartM: boundedParameter("closureStartM", closureStartM),
      triggerDistanceM: boundedParameter("triggerDistanceM", triggerDistanceM),
    },
  };
}

export function validateSelection(selection) {
  if (!selection || selection.templateId !== TEMPLATE_ID) {
    throw new CompileError("TEMPLATE_NOT_ALLOWED", "模型返回了未批准的场景模板。", {
      allowed: [TEMPLATE_ID],
      received: selection?.templateId ?? null,
    });
  }
  const allowedTopLevel = new Set(["templateId", "parameters"]);
  const extraTopLevel = Object.keys(selection).filter((key) => !allowedTopLevel.has(key));
  if (extraTopLevel.length > 0) {
    throw new CompileError("REMOTE_SCHEMA_CLOSED", "模型返回了未批准的顶层字段。", {
      extraFields: extraTopLevel,
    });
  }
  if (!selection.parameters || typeof selection.parameters !== "object" || Array.isArray(selection.parameters)) {
    throw new CompileError("REMOTE_SCHEMA_CLOSED", "parameters 必须是批准字段对象。");
  }
  const allowedParameters = new Set(Object.keys(PARAMETER_BOUNDS));
  const extraParameters = Object.keys(selection.parameters).filter((key) => !allowedParameters.has(key));
  if (extraParameters.length > 0) {
    throw new CompileError("REMOTE_SCHEMA_CLOSED", "模型返回了未批准的参数字段。", {
      extraFields: extraParameters,
    });
  }
  const parameters = {};
  for (const [name, bounds] of Object.entries(PARAMETER_BOUNDS)) {
    const value = Number(selection.parameters?.[name]);
    if (!Number.isFinite(value) || value < bounds.min || value > bounds.max) {
      throw new CompileError("PARAMETER_OUT_OF_RANGE", `${name} 超出批准范围。`, {
        name,
        min: bounds.min,
        max: bounds.max,
        received: selection.parameters?.[name] ?? null,
      });
    }
    parameters[name] = round(value, 2);
  }
  return { templateId: TEMPLATE_ID, parameters };
}

export function buildToolPlan() {
  return [
    { id: "task.preflight", label: "供给任务门禁", owner: "contract", status: "queued" },
    { id: "template.instantiate", label: "批准模板映射", owner: "compiler", status: "completed" },
    { id: "schema.validate", label: "Schema 校验", owner: "validator", status: "queued" },
    { id: "map.preflight", label: "地图预检", owner: "validator", status: "queued" },
    { id: "physics.preflight", label: "物理预检", owner: "validator", status: "queued" },
    { id: "observability.preflight", label: "可观测性门禁", owner: "validator", status: "queued" },
    { id: "sandbox.execute", label: "2D 批量预检", owner: "precheck", status: "queued" },
    { id: "metadrive.execute", label: "MetaDrive 权威执行", owner: "runner", status: "queued" },
    { id: "human.accept", label: "人工接受 / 缺口确认", owner: "reviewer", status: "queued" },
    { id: "result.package", label: "回执 / 资产封装", owner: "packager", status: "queued" },
  ];
}

export function compileFromSelection(intent, rawSelection, compiler = {}) {
  const selection = validateSelection(rawSelection);
  const map = MAP_CATALOG["urban-arterial-straight-v1"];
  const { egoSpeedKph, leadSpeedKph, closureStartM, triggerDistanceM } = selection.parameters;
  const leftLane = 0;
  const rightLane = 1;
  const leadStartXM = Math.max(52, closureStartM - 27);
  const scenarioKey = hashObject({ templateId: TEMPLATE_ID, parameters: selection.parameters });

  const scenario = {
    schemaVersion: SCHEMA_VERSION,
    scenarioId: `SF-WZM-${scenarioKey.toUpperCase()}`,
    title: "城市主干道施工区车道收窄并线",
    templateId: TEMPLATE_ID,
    source: {
      type: "natural_language",
      intent: String(intent).trim(),
      compiler: {
        mode: compiler.mode ?? "mock",
        name: compiler.name ?? "Deterministic Mock Compiler",
        version: compiler.version ?? "mock-compiler/1.0.0",
        model: compiler.model ?? null,
      },
    },
    map: {
      ...map,
      closedLane: rightLane,
      closureStartM,
    },
    environment: {
      illumination: "daylight",
      roadSurface: "dry",
      frictionCoefficient: 0.82,
    },
    ego: {
      id: "ego",
      initial: {
        xM: 10,
        yM: laneCenter(map, rightLane),
        laneIndex: rightLane,
        speedKph: egoSpeedKph,
      },
      dimensions: { lengthM: 4.7, widthM: 1.9 },
      maneuver: "merge_left",
      targetLaneIndex: leftLane,
      controller: { ...APPROVED_POLICY.controller },
    },
    actors: [
      {
        id: "lead-vehicle",
        type: "passenger_car",
        behavior: "constant_speed",
        initial: {
          xM: leadStartXM,
          yM: laneCenter(map, leftLane),
          laneIndex: leftLane,
          speedKph: leadSpeedKph,
        },
        dimensions: { lengthM: 4.8, widthM: 1.9 },
      },
      {
        id: "closure-cones",
        type: "traffic_cone_line",
        behavior: "static",
        initial: {
          xM: closureStartM,
          yM: laneCenter(map, rightLane),
          laneIndex: rightLane,
          speedKph: 0,
        },
        geometry: { count: 7, spacingM: 4, radiusM: 0.24 },
      },
    ],
    trigger: {
      id: "merge-trigger",
      type: "distance_to_lane_closure",
      actorId: "ego",
      zoneId: "closure-cones",
      lessThanM: triggerDistanceM,
    },
    expected: {
      policyId: APPROVED_POLICY.id,
      collisionCountMax: APPROVED_POLICY.expected.collisionCountMax,
      minTtcS: APPROVED_POLICY.expected.minTtcS,
      maxLateralAccelMps2: APPROVED_POLICY.expected.maxLateralAccelMps2,
      mergeCompletedBeforeXM: closureStartM - APPROVED_POLICY.expected.completionMarginM,
    },
    simulation: {
      engine: "scenarioforge-2d",
      durationS: 14,
      fixedTimeStepS: 0.05,
      seed: 20260715,
    },
    coverage: {
      method: "boundary-plus-baseline",
      dimensions: ["egoSpeedKph", "leadSpeedKph", "closureStartM"],
      plannedVariants: COVERAGE_VARIANTS.map((variant) => ({ ...variant })),
      currentVariantId: "custom",
    },
    provenance: [
      { path: "templateId", source: "approved-template", reference: TEMPLATE_ID },
      { path: "map.id", source: "map-catalog", reference: map.id },
      { path: "ego.initial.speedKph", source: "compiled-intent", reference: compiler.mode ?? "mock" },
      { path: "actors.lead-vehicle.initial.speedKph", source: "compiled-intent", reference: compiler.mode ?? "mock" },
      { path: "map.closureStartM", source: "compiled-intent", reference: compiler.mode ?? "mock" },
      { path: "expected.*", source: "approved-policy", reference: APPROVED_POLICY.id },
    ],
  };

  return {
    scenario,
    selection,
    toolPlan: buildToolPlan(),
    compiler: scenario.source.compiler,
  };
}

export function compileIntent(intent, compiler = {}) {
  return compileFromSelection(intent, classifyMockIntent(intent), {
    mode: "mock",
    name: "Deterministic Mock Compiler",
    version: "mock-compiler/1.0.0",
    ...compiler,
  });
}
