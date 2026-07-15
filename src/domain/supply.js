import {
  COVERAGE_VARIANTS,
  PARAMETER_BOUNDS,
  PRODUCT_VERSION,
  TEMPLATE_ID,
} from "./catalog.js";
import { compileFromSelection } from "./compiler.js";
import { runScenarioToCompletion } from "./simulator.js";
import { hashObject, sha256Object, stableStringify } from "./utils.js";
import { validateScenario } from "./validator.js";

export const DATA_SUPPLY_TASK_VERSION = "data-supply-task/1.0";
export const DATA_SUPPLY_RESULT_VERSION = "data-supply-result/1.0";
export const SIMULATION_SUPPLY_TASK_VERSION = "simulation-supply-task/1.0";
export const SIMULATION_SUPPLY_RESULT_VERSION = "simulation-supply-result/1.0";
export const SIMULATION_ASSET_VERSION = "simulation-scenario-asset/1.0";
export const REQUIRED_MODEL = "MiniMax-M3";

export const SUPPORTED_ROUTE_REASONS = Object.freeze([
  "REQUIRED_SIGNAL_ABSENT",
  "RARE_OR_UNSAFE",
  "CONTROLLED_PARAMETER_SWEEP",
  "COUNTERFACTUAL",
  "REGRESSION_REPRODUCTION",
]);

export const TERMINAL_PRECHECK_STATES = Object.freeze([
  "PRECHECK_PASSED",
  "PRECHECK_FAILED",
  "PRECHECK_BLOCKED",
]);

const DEMO_SAMPLE_TOKENS = Object.freeze([
  "2afb9d32310e4546a71cbe432911eca2",
  "cd21dbfc3bd749c7b10a5c42562e0c42",
  "88449a5cb1644a199c1c11f6ac034867",
]);

function issue(code, message, path) {
  return { code, message, path };
}

export function createDemoSupplyTask() {
  return {
    schemaVersion: DATA_SUPPLY_TASK_VERSION,
    taskId: "TASK-SF-WZ-001",
    demandRef: { id: "DEM-WZ-001", version: "1.0" },
    routeDecision: {
      id: "ROUTE-SIMULATION",
      type: "SIMULATION",
      reasonCode: "REQUIRED_SIGNAL_ABSENT",
      approvedByRole: "pnc_owner",
      approvedAt: "2026-07-15T11:05:00+08:00",
    },
    consumer: {
      team: "PNC 算法",
      function: "work_zone_merge",
      modelVersion: "pnc-2026.07.1",
      purpose: "regression",
    },
    inputAssetRefs: [
      {
        id: "labelguard-qualified-seed",
        version: "1.0",
        uri: "labelguard://manifests/LQM-WZ-001",
        digest: "sha256:06ac8a2853582d2852dec3084eb01ad243af9af54d9dd52dc06dd8cbd006cb53",
        requiredStatus: "QUALIFIED",
        status: "QUALIFIED",
        evidenceScope: "PUBLIC_DEMO_FIXTURE",
      },
    ],
    atomicPredicates: [
      {
        id: "P-LANE-CLOSURE",
        definitionId: "P-LANE-CLOSURE",
        category: "ROAD_EVENT",
        executorId: "scenarioforge.work-zone-runner/1.0",
        requiredModalities: ["drivable_area", "temporary_control", "ego_trajectory"],
        evidenceMaturity: "NOT_OBSERVABLE_IN_SOURCE",
        missingDataBehavior: "ROUTE_SIMULATION",
        version: "1.0",
      },
      {
        id: "P-PNC-RESPONSE",
        definitionId: "P-PNC-RESPONSE",
        category: "SYSTEM_BEHAVIOR",
        executorId: "scenarioforge.metadrive-evaluation/1.0",
        requiredModalities: ["planning", "control", "ego_state", "actor_tracks"],
        evidenceMaturity: "NOT_OBSERVABLE_IN_SOURCE",
        missingDataBehavior: "ROUTE_SIMULATION",
        version: "1.0",
      },
    ],
    seedRefs: [
      {
        kind: "nuscenes_scene",
        uri: "nuscenes://v1.0-mini/scene-0061",
        digest: "sha256:06ac8a2853582d2852dec3084eb01ad243af9af54d9dd52dc06dd8cbd006cb53",
        licenseRef: "CC-BY-NC-SA-4.0+nuScenes-Terms",
        sampleTokens: [...DEMO_SAMPLE_TOKENS],
      },
    ],
    acceptanceCriteria: [
      { id: "AC-SIM-01", metric: "collision_count", operator: "eq", value: 0, unit: "events", source: "pnc-owner", approvedBy: "pnc_owner" },
      { id: "AC-SIM-02", metric: "merge_completion_rate", operator: "gte", value: 0.95, unit: "ratio", source: "pnc-owner", approvedBy: "pnc_owner" },
    ],
    budget: { maxConcreteScenarios: 6, maxWallTimeMinutes: 20, maxParallelRuns: 2 },
    returnRef: {
      schemaVersion: DATA_SUPPLY_RESULT_VERSION,
      target: "sceneql://demands/DEM-WZ-001/results",
    },
    providerSpec: {
      schemaVersion: SIMULATION_SUPPLY_TASK_VERSION,
      provider: "ScenarioForge",
      routeReason: "CONTROLLED_PARAMETER_SWEEP",
      evaluationTarget: { mode: "agent_in_loop", agentRef: "pnc-2026.07.1" },
      realSeed: {
        sceneName: "scene-0061",
        sceneToken: "cc8c0bf57f984915a77078b10eb33198",
        sampleTokens: [...DEMO_SAMPLE_TOKENS],
        scope: "adjacent CAM_FRONT keyframes 14-16",
        cameraPreview: "/demo/nuscenes-scene-0061-cam-front-14.jpg",
        cameraPreviewDigest: "sha256:df99d43197ac44ec0b538e9d3ef3e35377156be7f5990ad2a518d920de5d99ef",
      },
      syntheticDeltas: [
        { id: "DELTA-WZ-01", type: "temporary_lane_closure", source: "SYNTHETIC_DELTA" },
        { id: "DELTA-WZ-02", type: "traffic_cone_taper", source: "SYNTHETIC_DELTA" },
        { id: "DELTA-WZ-03", type: "merge_gap_variation", source: "SYNTHETIC_DELTA" },
      ],
      coverageAxes: ["closure_position", "cone_spacing", "target_gap"],
      runnerProfile: "metadrive-workzone/1.0",
      demo: { publicFixture: true, enterpriseClaimAllowed: false },
    },
  };
}

export function validateDataSupplyTask(task) {
  const errors = [];
  if (task?.schemaVersion !== DATA_SUPPLY_TASK_VERSION) {
    errors.push(issue("TASK_SCHEMA_UNSUPPORTED", "仅支持 data-supply-task/1.0。", "schemaVersion"));
  }
  if (typeof task?.taskId !== "string" || !/^TASK-SF-[A-Z0-9-]{1,48}$/.test(task.taskId)) {
    errors.push(issue("TASK_ID_INVALID", "taskId 缺失或格式错误。", "taskId"));
  }
  if (!task?.demandRef?.id || !task?.demandRef?.version) {
    errors.push(issue("DEMAND_REF_MISSING", "必须绑定 Demand ID 与版本。", "demandRef"));
  }
  if (task?.routeDecision?.type !== "SIMULATION") {
    errors.push(issue("ROUTE_TYPE_UNSUPPORTED", "ScenarioForge 只接受已批准的 SIMULATION 路由。", "routeDecision.type"));
  }
  if (!task?.routeDecision?.approvedAt || !task?.routeDecision?.approvedByRole) {
    errors.push(issue("ROUTE_NOT_APPROVED", "仿真路由缺少人工批准记录。", "routeDecision"));
  }
  if (!task?.routeDecision?.id || !/^ROUTE-[A-Z0-9-]{1,48}$/.test(task.routeDecision.id)) {
    errors.push(issue("ROUTE_ID_INVALID", "RouteDecision ID 缺失或格式错误。", "routeDecision.id"));
  }
  if (!SUPPORTED_ROUTE_REASONS.includes(task?.routeDecision?.reasonCode)) {
    errors.push(issue("ROUTE_REASON_UNSUPPORTED", "路由原因不在批准闭集中。", "routeDecision.reasonCode"));
  }
  if (task?.providerSpec?.schemaVersion !== SIMULATION_SUPPLY_TASK_VERSION) {
    errors.push(issue("PROVIDER_SPEC_UNSUPPORTED", "缺少 simulation-supply-task/1.0 providerSpec。", "providerSpec.schemaVersion"));
  }
  if (!SUPPORTED_ROUTE_REASONS.includes(task?.providerSpec?.routeReason)) {
    errors.push(issue("PROVIDER_ROUTE_REASON_UNSUPPORTED", "场景供给原因不在批准闭集中。", "providerSpec.routeReason"));
  }
  const target = task?.providerSpec?.evaluationTarget;
  if (!target || !["scenario_only", "agent_in_loop"].includes(target.mode)) {
    errors.push(issue("EVALUATION_MODE_UNSUPPORTED", "evaluationTarget 仅支持 scenario_only 或 agent_in_loop。", "providerSpec.evaluationTarget.mode"));
  }
  if (target?.mode === "agent_in_loop" && !target.agentRef) {
    errors.push(issue("AGENT_REF_REQUIRED", "agent_in_loop 必须绑定 agentRef。", "providerSpec.evaluationTarget.agentRef"));
  }
  if (target?.mode === "agent_in_loop" && target.agentRef !== task?.consumer?.modelVersion) {
    errors.push(issue("AGENT_REF_MISMATCH", "agentRef 必须与 Consumer modelVersion 一致。", "providerSpec.evaluationTarget.agentRef"));
  }
  if (!task?.consumer?.function || !task?.consumer?.modelVersion || !task?.consumer?.purpose) {
    errors.push(issue("CONSUMER_INCOMPLETE", "Consumer function、modelVersion 与 purpose 均为必填。", "consumer"));
  }
  if (!Array.isArray(task?.seedRefs) || task.seedRefs.length === 0) {
    errors.push(issue("REAL_SEED_MISSING", "至少需要一个可追溯真实种子引用。", "seedRefs"));
  }
  if (!Array.isArray(task?.providerSpec?.syntheticDeltas) || task.providerSpec.syntheticDeltas.length === 0) {
    errors.push(issue("SYNTHETIC_DELTA_MISSING", "必须显式声明合成变化。", "providerSpec.syntheticDeltas"));
  } else if (task.providerSpec.syntheticDeltas.some((delta) => delta.source !== "SYNTHETIC_DELTA")) {
    errors.push(issue("SYNTHETIC_DELTA_PROVENANCE", "合成变化必须标记为 SYNTHETIC_DELTA。", "providerSpec.syntheticDeltas"));
  }
  if (task?.budget?.maxConcreteScenarios !== COVERAGE_VARIANTS.length) {
    errors.push(issue("CONCRETE_BUDGET_MISMATCH", "当前批准计划固定为 6 个 concrete scenarios。", "budget.maxConcreteScenarios"));
  }
  const requiredSeed = task?.inputAssetRefs?.find((asset) => asset.requiredStatus === "QUALIFIED");
  if (!requiredSeed) {
    errors.push(issue("SEED_QUALIFICATION_REF_MISSING", "必须绑定一个要求 QUALIFIED 的 seed 资产。", "inputAssetRefs"));
  } else if (requiredSeed.status !== "QUALIFIED") {
    errors.push(issue("SEED_QUALIFICATION_PENDING", "真实种子尚未通过 LabelGuard 资格门禁。", "inputAssetRefs"));
  }
  if (task?.returnRef?.schemaVersion !== DATA_SUPPLY_RESULT_VERSION || !task?.returnRef?.target) {
    errors.push(issue("RETURN_REF_INVALID", "必须提供 data-supply-result/1.0 回传地址。", "returnRef"));
  }
  return {
    valid: errors.length === 0,
    schemaVersion: "simulation-task-preflight/1.0",
    taskId: task?.taskId ?? null,
    idempotencyKey: task?.taskId && task?.demandRef?.id && task?.routeDecision?.id
      ? `sf:${hashObject({ taskId: task.taskId, demandRef: task.demandRef, routeDecisionId: task.routeDecision.id })}`
      : null,
    errors,
  };
}

function parametersForVariant(variant) {
  const parameters = {};
  for (const [name, bounds] of Object.entries(PARAMETER_BOUNDS)) {
    parameters[name] = variant[name] ?? bounds.default;
  }
  return parameters;
}

export function createConcreteScenarioPlan(task) {
  const preflight = validateDataSupplyTask(task);
  if (!preflight.valid) {
    return { schemaVersion: "concrete-scenario-plan/1.0", taskId: task?.taskId ?? null, status: "BLOCKED", preflight, scenarios: [] };
  }
  const scenarios = COVERAGE_VARIANTS.map((variant, index) => {
    const selection = { templateId: TEMPLATE_ID, parameters: parametersForVariant(variant) };
    const compilation = compileFromSelection(
      `Approved supply task ${task.taskId} / ${variant.id}`,
      selection,
      { mode: "task", name: "Approved Task Mapper", version: "task-mapper/1.0.0", model: null },
    );
    compilation.scenario.source = {
      type: "data_supply_task",
      taskId: task.taskId,
      demandRef: { ...task.demandRef },
      routeDecisionId: task.routeDecision.id,
      compiler: compilation.scenario.source.compiler,
    };
    compilation.scenario.coverage.currentVariantId = variant.id;
    compilation.scenario.coverage.dimensions = [...task.providerSpec.coverageAxes];
    compilation.scenario.simulation.seed += index;
    const lead = compilation.scenario.actors.find((actor) => actor.id === "lead-vehicle");
    const cones = compilation.scenario.actors.find((actor) => actor.id === "closure-cones");
    lead.initial.xM = variant.closureStartM - variant.targetGapM;
    cones.geometry.spacingM = variant.coneSpacingM;
    compilation.scenario.scenarioId = `SF-WZM-${hashObject({ templateId: TEMPLATE_ID, variant }).toUpperCase()}`;
    compilation.scenario.provenance.push(
      { path: "seed", source: "REAL_SEED", reference: task.providerSpec.realSeed.sceneName },
      { path: "map.closureStartM", source: "SYNTHETIC_DELTA", reference: "DELTA-WZ-01" },
      { path: "actors.closure-cones", source: "SYNTHETIC_DELTA", reference: "DELTA-WZ-02" },
      { path: "actors.lead-vehicle.initial.xM", source: "SYNTHETIC_DELTA", reference: "DELTA-WZ-03" },
    );
    return {
      ordinal: index + 1,
      concreteScenarioId: `${task.taskId}-${String(index + 1).padStart(2, "0")}`,
      variantId: variant.id,
      parameters: { ...selection.parameters, coneSpacingM: variant.coneSpacingM, targetGapM: variant.targetGapM },
      scenario: compilation.scenario,
    };
  });
  return {
    schemaVersion: "concrete-scenario-plan/1.0",
    taskId: task.taskId,
    status: "READY",
    preflight,
    coverageAxes: [...task.providerSpec.coverageAxes],
    planned: scenarios.length,
    scenarios,
  };
}

export function runBrowserPrecheck(task) {
  const plan = createConcreteScenarioPlan(task);
  if (plan.status !== "READY") {
    return {
      schemaVersion: "browser-precheck-report/1.0",
      taskId: task?.taskId ?? null,
      runner: { id: "scenarioforge-2d", role: "precheck_only" },
      status: "BLOCKED",
      planned: 0,
      executed: 0,
      scenarios: [],
      limitations: ["Task preflight failed; no browser run was executed."],
    };
  }
  const scenarios = plan.scenarios.map((item) => {
    const validation = validateScenario(item.scenario);
    if (!validation.valid) {
      return {
        concreteScenarioId: item.concreteScenarioId,
        variantId: item.variantId,
        parameters: item.parameters,
        state: "PRECHECK_BLOCKED",
        validation,
        run: null,
      };
    }
    const run = runScenarioToCompletion(item.scenario);
    return {
      concreteScenarioId: item.concreteScenarioId,
      variantId: item.variantId,
      parameters: item.parameters,
      state: run.metrics.outcome === "PASSED" ? "PRECHECK_PASSED" : "PRECHECK_FAILED",
      validation,
      run,
    };
  });
  return {
    schemaVersion: "browser-precheck-report/1.0",
    taskId: task.taskId,
    runner: {
      id: "scenarioforge-2d",
      version: "scenarioforge-2d/1.0.0",
      role: "precheck_only",
      authority: false,
    },
    evaluationLabel: "reference-controller execution sanity",
    targetAgentRef: task.providerSpec.evaluationTarget.agentRef ?? null,
    targetAgentExecuted: false,
    status: scenarios.every((item) => TERMINAL_PRECHECK_STATES.includes(item.state)) ? "COMPLETED" : "INCOMPLETE",
    planned: scenarios.length,
    executed: scenarios.filter((item) => item.run).length,
    passed: scenarios.filter((item) => item.state === "PRECHECK_PASSED").length,
    failed: scenarios.filter((item) => item.state === "PRECHECK_FAILED").length,
    blocked: scenarios.filter((item) => item.state === "PRECHECK_BLOCKED").length,
    scenarios,
    limitations: [
      "Browser 2D is a deterministic precheck, not the authoritative MetaDrive runner.",
      "A PRECHECK_PASSED state is not a PNC pass or a real-road safety conclusion.",
    ],
  };
}

export function createMetaDriveCapabilityGap(plan, reason = {}) {
  const scenarios = (plan?.scenarios ?? []).map((item) => ({
    concreteScenarioId: item.concreteScenarioId,
    variantId: item.variantId,
    state: "CAPABILITY_GAP",
    run: null,
  }));
  return {
    schemaVersion: "runner-execution-report/1.0",
    runnerProfile: {
      id: "metadrive-workzone/1.0",
      engine: "MetaDrive",
      role: "authoritative",
      authority: true,
      available: false,
      version: reason.version ?? null,
    },
    status: "CAPABILITY_GAP",
    reasonCode: reason.code ?? "METADRIVE_MODULE_MISSING",
    reason: reason.message ?? "MetaDrive is not installed in the current execution environment.",
    planned: scenarios.length,
    executed: 0,
    blocked: scenarios.length,
    concreteRuns: scenarios,
    limitations: ["No authoritative run occurred; browser 2D results cannot replace this report."],
  };
}

export function validateAuthoritativeReport(report, plan, task) {
  const errors = [];
  if (report?.schemaVersion !== "runner-execution-report/1.0") errors.push("runner report schemaVersion is invalid");
  if (report?.runnerProfile?.engine !== "MetaDrive" || report?.runnerProfile?.authority !== true) {
    errors.push("authoritative runner must be MetaDrive");
  }
  if (report?.status === "COMPLETED") {
    if (report.concreteRuns?.length !== plan.scenarios.length) errors.push("authoritative run count does not match plan");
    if (report.executed !== plan.scenarios.length || report.blocked !== 0) errors.push("authoritative execution summary is incomplete");
    if (report.runnerProfile?.available !== true || !report.runnerProfile?.version) errors.push("authoritative runner version/availability is missing");
    const ids = new Set(report.concreteRuns?.map((item) => item.concreteScenarioId));
    for (const scenario of plan.scenarios) {
      if (!ids.has(scenario.concreteScenarioId)) errors.push(`missing authoritative run: ${scenario.concreteScenarioId}`);
    }
    for (const run of report.concreteRuns ?? []) {
      if (!run.runId || !run.traceDigest) errors.push(`run lineage is incomplete: ${run.concreteScenarioId ?? "unknown"}`);
      if (!["PASSED", "FAILED"].includes(run.state)) errors.push(`run state is not terminal: ${run.concreteScenarioId ?? "unknown"}`);
      if (!Number.isInteger(run.metrics?.collisionCount) || typeof run.metrics?.mergeCompleted !== "boolean") {
        errors.push(`required run metrics are missing: ${run.concreteScenarioId ?? "unknown"}`);
      }
    }
    const totalCollisions = (report.concreteRuns ?? []).reduce((sum, run) => sum + (run.metrics?.collisionCount ?? 0), 0);
    const mergeCompletionRate = (report.concreteRuns ?? []).filter((run) => run.metrics?.mergeCompleted).length / plan.scenarios.length;
    if (report.acceptanceSummary?.collisionCount !== totalCollisions) errors.push("collision acceptance summary mismatch");
    if (Math.abs((report.acceptanceSummary?.mergeCompletionRate ?? -1) - mergeCompletionRate) > 1e-9) {
      errors.push("merge completion acceptance summary mismatch");
    }
    if (task.providerSpec.evaluationTarget.mode === "agent_in_loop" && report.agentRef !== task.providerSpec.evaluationTarget.agentRef) {
      errors.push("authoritative report agentRef mismatch");
    }
  } else if (report?.status !== "CAPABILITY_GAP") {
    errors.push("runner report status must be COMPLETED or CAPABILITY_GAP");
  }
  return { valid: errors.length === 0, errors };
}

export function evaluateAcceptanceCriteria(task, report) {
  const values = {
    collision_count: report?.acceptanceSummary?.collisionCount,
    merge_completion_rate: report?.acceptanceSummary?.mergeCompletionRate,
  };
  const evaluations = (task?.acceptanceCriteria ?? []).map((criterion) => {
    const actual = values[criterion.metric];
    let passed = false;
    if (Number.isFinite(actual)) {
      if (criterion.operator === "eq") passed = actual === criterion.value;
      if (criterion.operator === "gte") passed = actual >= criterion.value;
      if (criterion.operator === "lte") passed = actual <= criterion.value;
    }
    return { id: criterion.id, metric: criterion.metric, operator: criterion.operator, limit: criterion.value, actual, passed };
  });
  return {
    policySource: "DataSupplyTask.acceptanceCriteria",
    complete: evaluations.length > 0 && evaluations.every((item) => Number.isFinite(item.actual)),
    passed: evaluations.length > 0 && evaluations.every((item) => item.passed),
    evaluations,
  };
}

function buildSimulationAsset({ task, plan, report, humanDecision, acceptanceEvaluation }) {
  const content = {
    schemaVersion: SIMULATION_ASSET_VERSION,
    taskRef: { id: task.taskId, demandRef: task.demandRef },
    consumer: task.consumer,
    seedBoundary: {
      realSeed: task.providerSpec.realSeed,
      syntheticDeltas: task.providerSpec.syntheticDeltas,
      neverConflated: true,
    },
    scenarioFamily: TEMPLATE_ID,
    concreteScenarioIds: plan.scenarios.map((item) => item.concreteScenarioId),
    runnerProfile: report.runnerProfile,
    agentRef: task.providerSpec.evaluationTarget.agentRef ?? null,
    runRefs: report.concreteRuns.map((item) => ({
      concreteScenarioId: item.concreteScenarioId,
      runId: item.runId,
      traceDigest: item.traceDigest,
      state: item.state,
      metrics: item.metrics,
    })),
    acceptanceEvaluation,
    humanDecision,
    limitations: ["Simulation evidence is not a real-road safety conclusion."],
  };
  const digest = `sha256:${sha256Object(content)}`;
  return {
    assetId: `SSA-${digest.slice("sha256:".length, "sha256:".length + 12).toUpperCase()}`,
    version: "1.0",
    digest,
    digestAlgorithm: "sha256",
    ...content,
  };
}

export function buildDataSupplyResult({ task, browserPrecheck, authoritativeReport, humanDecision }) {
  const taskPreflight = validateDataSupplyTask(task);
  if (!taskPreflight.valid) throw new Error("Cannot build a result for an invalid DataSupplyTask.");
  const plan = createConcreteScenarioPlan(task);
  const runnerValidation = validateAuthoritativeReport(authoritativeReport, plan, task);
  if (!runnerValidation.valid) throw new Error(`Invalid authoritative report: ${runnerValidation.errors.join("; ")}`);
  if (browserPrecheck?.taskId !== task.taskId || browserPrecheck?.status !== "COMPLETED") {
    throw new Error("A completed browser precheck report is required.");
  }
  if (!humanDecision?.role || !humanDecision?.decidedAt || Number.isNaN(Date.parse(humanDecision.decidedAt))) {
    throw new Error("A role-bound, timestamped human decision is required.");
  }
  const acceptanceEvaluation = authoritativeReport.status === "COMPLETED"
    ? evaluateAcceptanceCriteria(task, authoritativeReport)
    : null;

  if (authoritativeReport.status === "CAPABILITY_GAP") {
    if (humanDecision?.decision !== "ACKNOWLEDGE_CAPABILITY_GAP") {
      throw new Error("Capability gaps must be explicitly acknowledged before return.");
    }
    if (humanDecision.role !== "simulation_engineer") {
      throw new Error("Only the simulation_engineer role may acknowledge this runner capability gap.");
    }
    return {
      schemaVersion: DATA_SUPPLY_RESULT_VERSION,
      taskId: task.taskId,
      provider: "ScenarioForge",
      status: "CAPABILITY_GAP",
      assetRef: null,
      evidenceSummary: { browserPrecheck: { planned: browserPrecheck.planned, passed: browserPrecheck.passed }, authoritativeRuns: 0 },
      qualityResult: "NOT_EVALUATED_BY_AUTHORITATIVE_RUNNER",
      limitations: [...browserPrecheck.limitations, ...authoritativeReport.limitations],
      humanDecision,
      providerResult: {
        schemaVersion: SIMULATION_SUPPLY_RESULT_VERSION,
        evaluationMode: task.providerSpec.evaluationTarget.mode,
        agentRef: task.providerSpec.evaluationTarget.agentRef ?? null,
        runnerProfile: authoritativeReport.runnerProfile,
        planned: authoritativeReport.planned,
        executed: 0,
        blocked: authoritativeReport.blocked,
        status: "CAPABILITY_GAP",
        reasonCode: authoritativeReport.reasonCode,
      },
    };
  }

  if (humanDecision?.decision !== "ACCEPT") {
    return {
      schemaVersion: DATA_SUPPLY_RESULT_VERSION,
      taskId: task.taskId,
      provider: "ScenarioForge",
      status: humanDecision?.decision === "REJECT" ? "REJECTED" : "REWORK",
      assetRef: null,
      evidenceSummary: { browserPrecheck: { planned: browserPrecheck.planned, passed: browserPrecheck.passed }, authoritativeRuns: authoritativeReport.executed },
      qualityResult: "NOT_ACCEPTED",
      limitations: ["Human acceptance is required before asset publication."],
      humanDecision,
      providerResult: { schemaVersion: SIMULATION_SUPPLY_RESULT_VERSION, status: "NOT_ACCEPTED" },
    };
  }

  const requiredAcceptanceRole = task.providerSpec.evaluationTarget.mode === "agent_in_loop" ? "pnc_owner" : "simulation_engineer";
  if (humanDecision.role !== requiredAcceptanceRole) {
    throw new Error(`Only the ${requiredAcceptanceRole} role may accept this simulation asset.`);
  }

  if (!acceptanceEvaluation?.complete || !acceptanceEvaluation.passed) {
    throw new Error("Approved acceptance criteria are not satisfied; ACCEPT is not allowed.");
  }
  const asset = buildSimulationAsset({ task, plan, report: authoritativeReport, humanDecision, acceptanceEvaluation });
  return {
    schemaVersion: DATA_SUPPLY_RESULT_VERSION,
    taskId: task.taskId,
    provider: "ScenarioForge",
    status: "ACCEPTED",
    assetRef: { id: asset.assetId, version: asset.version, manifestHash: asset.digest },
    evidenceSummary: { browserPrecheck: { planned: browserPrecheck.planned, passed: browserPrecheck.passed }, authoritativeRuns: authoritativeReport.executed },
    qualityResult: task.providerSpec.evaluationTarget.mode === "agent_in_loop" ? "ACCEPTED_FOR_REGRESSION" : "SCENARIO_EXECUTION_SANITY_ONLY",
    limitations: asset.limitations,
    humanDecision,
    providerResult: {
      schemaVersion: SIMULATION_SUPPLY_RESULT_VERSION,
      evaluationMode: task.providerSpec.evaluationTarget.mode,
      agentRef: task.providerSpec.evaluationTarget.agentRef ?? null,
      runnerProfile: authoritativeReport.runnerProfile,
      planned: plan.scenarios.length,
      executed: authoritativeReport.executed,
      blocked: authoritativeReport.blocked ?? 0,
      acceptanceEvaluation,
      asset,
    },
  };
}

function encodeUtf8(value) {
  if (typeof Buffer !== "undefined") return Buffer.from(value, "utf8").toString("base64");
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function decodeUtf8(value) {
  if (typeof Buffer !== "undefined") return Buffer.from(value, "base64").toString("utf8");
  const binary = atob(value);
  return new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)));
}

export function encodeTaskFragment(task) {
  return encodeUtf8(stableStringify(task)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
}

export function decodeTaskFragment(fragment) {
  const normalized = String(fragment).replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return JSON.parse(decodeUtf8(padded));
}

export function productMetadata() {
  return { name: "ScenarioForge", version: PRODUCT_VERSION, requiredModel: REQUIRED_MODEL };
}
