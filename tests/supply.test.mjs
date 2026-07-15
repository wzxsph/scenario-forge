import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDataSupplyResult,
  createConcreteScenarioPlan,
  createDemoSupplyTask,
  createMetaDriveCapabilityGap,
  decodeTaskFragment,
  encodeTaskFragment,
  runBrowserPrecheck,
  validateDataSupplyTask,
} from "../src/domain/supply.js";
import { deepClone, stableStringify } from "../src/domain/utils.js";

test("SceneQL contract values stay fixed at the ScenarioForge boundary", () => {
  const task = createDemoSupplyTask();
  assert.equal(task.schemaVersion, "data-supply-task/1.0");
  assert.equal(task.taskId, "TASK-SF-WZ-001");
  assert.deepEqual(task.demandRef, { id: "DEM-WZ-001", version: "1.0" });
  assert.equal(task.routeDecision.id, "ROUTE-SIMULATION");
  assert.equal(task.routeDecision.type, "SIMULATION");
  assert.equal(task.providerSpec.schemaVersion, "simulation-supply-task/1.0");
  assert.equal(task.seedRefs[0].digest, "sha256:06ac8a2853582d2852dec3084eb01ad243af9af54d9dd52dc06dd8cbd006cb53");
  assert.deepEqual(task.seedRefs[0].sampleTokens, [
    "2afb9d32310e4546a71cbe432911eca2",
    "cd21dbfc3bd749c7b10a5c42562e0c42",
    "88449a5cb1644a199c1c11f6ac034867",
  ]);
  assert.deepEqual(task.providerSpec.coverageAxes, ["closure_position", "cone_spacing", "target_gap"]);
  assert.equal(validateDataSupplyTask(task).valid, true);
});

test("task preflight rejects unapproved routes, missing agent refs and hidden synthetic provenance", () => {
  const wrongRoute = deepClone(createDemoSupplyTask());
  wrongRoute.routeDecision.type = "DATA_QA";
  assert(validateDataSupplyTask(wrongRoute).errors.some((item) => item.code === "ROUTE_TYPE_UNSUPPORTED"));

  const missingAgent = deepClone(createDemoSupplyTask());
  delete missingAgent.providerSpec.evaluationTarget.agentRef;
  assert(validateDataSupplyTask(missingAgent).errors.some((item) => item.code === "AGENT_REF_REQUIRED"));

  const mismatchedAgent = deepClone(createDemoSupplyTask());
  mismatchedAgent.providerSpec.evaluationTarget.agentRef = "pnc-other-version";
  assert(validateDataSupplyTask(mismatchedAgent).errors.some((item) => item.code === "AGENT_REF_MISMATCH"));

  const hiddenDelta = deepClone(createDemoSupplyTask());
  hiddenDelta.providerSpec.syntheticDeltas[0].source = "REAL_SEED";
  assert(validateDataSupplyTask(hiddenDelta).errors.some((item) => item.code === "SYNTHETIC_DELTA_PROVENANCE"));

  const pendingSeed = deepClone(createDemoSupplyTask());
  pendingSeed.inputAssetRefs[0].status = "PENDING";
  assert(validateDataSupplyTask(pendingSeed).errors.some((item) => item.code === "SEED_QUALIFICATION_PENDING"));
});

test("scenario_only is supported and labeled as reference-controller execution sanity", () => {
  const task = deepClone(createDemoSupplyTask());
  task.providerSpec.evaluationTarget = { mode: "scenario_only" };
  assert.equal(validateDataSupplyTask(task).valid, true);
  const report = runBrowserPrecheck(task);
  assert.equal(report.evaluationLabel, "reference-controller execution sanity");
});

test("six concrete scenarios reach explicit deterministic precheck terminal states", () => {
  const task = createDemoSupplyTask();
  const plan = createConcreteScenarioPlan(task);
  assert.equal(plan.status, "READY");
  assert.equal(plan.scenarios.length, 6);
  assert.equal(new Set(plan.scenarios.map((item) => item.concreteScenarioId)).size, 6);
  const report = runBrowserPrecheck(task);
  assert.equal(report.status, "COMPLETED");
  assert.equal(report.planned, 6);
  assert.equal(report.executed, 6);
  assert.equal(report.scenarios.every((item) => /^PRECHECK_(PASSED|FAILED|BLOCKED)$/.test(item.state)), true);
  assert.equal(report.scenarios.every((item) => item.state === "PRECHECK_PASSED"), true);
  assert.equal(report.runner.authority, false);
  assert.equal(report.evaluationLabel, "reference-controller execution sanity");
  assert.equal(report.targetAgentRef, "pnc-2026.07.1");
  assert.equal(report.targetAgentExecuted, false);
});

test("MetaDrive capability gap returns no asset and cannot be accepted as a pass", () => {
  const task = createDemoSupplyTask();
  const precheck = runBrowserPrecheck(task);
  const gap = createMetaDriveCapabilityGap(createConcreteScenarioPlan(task));
  assert.throws(() => buildDataSupplyResult({
    task,
    browserPrecheck: precheck,
    authoritativeReport: gap,
    humanDecision: { decision: "ACCEPT", role: "pnc_owner", decidedAt: "2026-07-15T12:00:00+08:00" },
  }));
  const result = buildDataSupplyResult({
    task,
    browserPrecheck: precheck,
    authoritativeReport: gap,
    humanDecision: { decision: "ACKNOWLEDGE_CAPABILITY_GAP", role: "simulation_engineer", decidedAt: "2026-07-15T12:00:00+08:00" },
  });
  assert.equal(result.schemaVersion, "data-supply-result/1.0");
  assert.equal(result.provider, "ScenarioForge");
  assert.equal(result.taskId, "TASK-SF-WZ-001");
  assert.equal(result.status, "CAPABILITY_GAP");
  assert.equal(result.assetRef, null);
  assert.equal(result.providerResult.agentRef, "pnc-2026.07.1");
  assert.equal(result.providerResult.executed, 0);
});

test("a completed MetaDrive report plus human acceptance publishes SimulationScenarioAsset", () => {
  const task = createDemoSupplyTask();
  const plan = createConcreteScenarioPlan(task);
  const precheck = runBrowserPrecheck(task);
  const authoritativeReport = {
    schemaVersion: "runner-execution-report/1.0",
    runnerProfile: { id: "metadrive-workzone/1.0", engine: "MetaDrive", role: "authoritative", authority: true, available: true, version: "test-fixture" },
    status: "COMPLETED",
    agentRef: "pnc-2026.07.1",
    planned: 6,
    executed: 6,
    blocked: 0,
    concreteRuns: plan.scenarios.map((item, index) => ({
      concreteScenarioId: item.concreteScenarioId,
      state: "PASSED",
      runId: `META-RUN-${index + 1}`,
      traceDigest: `fixture-${index + 1}`,
      metrics: { collisionCount: 0, mergeCompleted: true },
    })),
    acceptanceSummary: { collisionCount: 0, mergeCompletionRate: 1 },
  };
  const result = buildDataSupplyResult({
    task,
    browserPrecheck: precheck,
    authoritativeReport,
    humanDecision: { decision: "ACCEPT", role: "pnc_owner", decidedAt: "2026-07-15T12:00:00+08:00" },
  });
  assert.equal(result.status, "ACCEPTED");
  assert.match(result.assetRef.id, /^SSA-/);
  assert.match(result.assetRef.manifestHash, /^sha256:[0-9a-f]{64}$/);
  assert.equal(result.providerResult.schemaVersion, "simulation-supply-result/1.0");
  assert.equal(result.providerResult.agentRef, "pnc-2026.07.1");
  assert.equal(result.providerResult.asset.seedBoundary.neverConflated, true);
  assert.equal(result.providerResult.asset.digestAlgorithm, "sha256");
  assert.equal(result.providerResult.acceptanceEvaluation.passed, true);

  const failedCriteria = structuredClone(authoritativeReport);
  failedCriteria.concreteRuns[0].metrics.collisionCount = 1;
  failedCriteria.acceptanceSummary.collisionCount = 1;
  assert.throws(() => buildDataSupplyResult({
    task,
    browserPrecheck: precheck,
    authoritativeReport: failedCriteria,
    humanDecision: { decision: "ACCEPT", role: "pnc_owner", decidedAt: "2026-07-15T12:00:00+08:00" },
  }), /acceptance criteria/);
});

test("URL fragment transport is deterministic and lossless", () => {
  const task = createDemoSupplyTask();
  const encoded = encodeTaskFragment(task);
  assert.doesNotMatch(encoded, /[+/=]/);
  assert.equal(stableStringify(decodeTaskFragment(encoded)), stableStringify(task));
});
