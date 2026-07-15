import { buildScenarioArtifact } from "./domain/artifact.js";
import { compileIntent } from "./domain/compiler.js";
import { toScenarioDsl } from "./domain/dsl.js";
import {
  createRoadViewport,
  getVehicleHeadingRad,
  getVehicleRenderGeometry,
} from "./domain/rendering.js";
import { SimulationEngine } from "./domain/simulator.js";
import {
  buildDataSupplyResult,
  createConcreteScenarioPlan,
  createDemoSupplyTask,
  createMetaDriveCapabilityGap,
  decodeTaskFragment,
  runBrowserPrecheck,
  validateDataSupplyTask,
} from "./domain/supply.js";
import { deepClone, hashObject, round, toKph } from "./domain/utils.js";
import { validateScenario } from "./domain/validator.js";

const examples = {
  baseline: "测试城市主干道施工区右车道封闭：自车以 42 km/h 行驶，前车以 24 km/h 行驶，封闭点在 85 米，提前 45 米开始并线。",
  fast: "施工区车道收窄测试：自车以 50 km/h 行驶，前车以 28 km/h 行驶，施工区起点在 100 米，提前 55 米并线。",
  tight: "验证锥桶封闭前平稳并线：自车以 35 km/h 行驶，前车以 18 km/h 行驶，锥桶起点在 75 米，提前 45 米触发。",
};

const isStaticDeployment = document
  .querySelector('meta[name="scenarioforge-runtime"]')
  ?.getAttribute("content") === "static";

const state = {
  backend: { mode: "mock", ready: true, model: null },
  compilation: null,
  scenario: null,
  dsl: "",
  validation: null,
  engine: null,
  runResult: null,
  artifact: null,
  runPhase: "ready",
  playing: false,
  frameId: null,
  supplyTask: createDemoSupplyTask(),
  taskPreflight: null,
  concretePlan: null,
  batchPrecheck: null,
  runnerReport: null,
  dataSupplyResult: null,
};

const dom = Object.fromEntries(
  [
    "compiler-mode", "compile-state", "intent-input", "compile-button", "compile-error",
    "ego-speed", "lead-speed", "closure-start", "trigger-distance", "policy-ttc",
    "tool-plan", "plan-count", "run-status", "run-button", "pause-button", "reset-button",
    "simulation-canvas", "sim-time", "timeline-progress", "duration-label", "metric-collision",
    "metric-ttc", "metric-lateral", "metric-merge", "metric-merge-detail", "metric-coverage",
    "metric-variants", "event-list", "trace-digest", "scenario-id", "tab-structure",
    "dsl-output", "validation-summary", "validation-gates", "artifact-content", "export-button", "toast",
    "header-demand", "task-id", "task-consumer", "task-evaluation", "task-route", "seed-preview",
    "run-batch-button", "runner-profile", "evaluation-disclosure", "batch-content", "result-action-button",
  ].map((id) => [id, document.getElementById(id)]),
);

function taskFromLocation() {
  const fragment = window.location.hash.replace(/^#/, "");
  const query = fragment.includes("?") ? fragment.slice(fragment.indexOf("?") + 1) : fragment;
  const params = new URLSearchParams(query);
  const encoded = params.get("task");
  if (!encoded) return null;
  try {
    const task = decodeTaskFragment(encoded);
    const validation = validateDataSupplyTask(task);
    if (!validation.valid) showToast(`任务被预检阻断 · ${validation.errors.map((item) => item.code).join(", ")}`);
    return task;
  } catch (error) {
    showToast(`任务链接无效 · ${error.message}`);
    return {
      schemaVersion: "invalid-import",
      taskId: "IMPORT-BLOCKED",
      demandRef: { id: "INVALID-IMPORT", version: "0" },
      routeDecision: { type: "BLOCKED", reasonCode: "INVALID_TASK_FRAGMENT" },
      consumer: {},
      providerSpec: { evaluationTarget: { mode: "scenario_only" }, realSeed: {} },
    };
  }
}

function showToast(message) {
  dom.toast.textContent = message;
  dom.toast.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => { dom.toast.hidden = true; }, 2400);
}

function setCompileError(error) {
  if (!error) {
    dom["compile-error"].hidden = true;
    dom["compile-error"].textContent = "";
    return;
  }
  dom["compile-error"].textContent = `${error.code ? `${error.code} · ` : ""}${error.message}`;
  dom["compile-error"].hidden = false;
}

async function loadBackendStatus() {
  if (isStaticDeployment) {
    state.backend = { mode: "mock", ready: true, model: null };
    renderCompilerMode();
    return;
  }
  try {
    const response = await fetch("/api/status", { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error("status unavailable");
    const payload = await response.json();
    state.backend = {
      mode: payload.mode === "remote" ? "remote" : "mock",
      ready: Boolean(payload.ready),
      model: payload.model || null,
    };
  } catch {
    state.backend = { mode: "mock", ready: true, model: null };
  }
  renderCompilerMode();
}

function initializeSupplyTask(task) {
  state.supplyTask = task;
  state.taskPreflight = validateDataSupplyTask(task);
  state.concretePlan = createConcreteScenarioPlan(task);
  state.batchPrecheck = null;
  state.dataSupplyResult = null;
  if (!state.runnerReport || state.runnerReport.status === "CAPABILITY_GAP") {
    state.runnerReport = createMetaDriveCapabilityGap(state.concretePlan);
  }
}

async function loadRunnerStatus() {
  let report;
  if (isStaticDeployment) {
    report = createMetaDriveCapabilityGap(state.concretePlan, {
      code: "AUTHORITATIVE_RUNNER_NOT_CONNECTED",
      message: "Static preview is not connected to the authoritative MetaDrive adapter.",
    });
  } else try {
    const response = await fetch("/api/runner/status", { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error("runner status unavailable");
    report = await response.json();
  } catch {
    report = createMetaDriveCapabilityGap(state.concretePlan, {
      code: "AUTHORITATIVE_RUNNER_NOT_CONNECTED",
      message: "Static preview is not connected to the authoritative MetaDrive adapter.",
    });
  }
  state.runnerReport = report.status === "CAPABILITY_GAP"
    ? createMetaDriveCapabilityGap(state.concretePlan, {
        code: report.reasonCode,
        message: report.reason,
        version: report.runnerProfile?.version,
      })
    : report;
  renderRunnerProfile();
  renderArtifact();
  renderToolPlan();
}

function renderSupplyContext() {
  const task = state.supplyTask;
  const target = task?.providerSpec?.evaluationTarget;
  dom["header-demand"].textContent = state.taskPreflight?.valid
    ? `${task?.demandRef?.id ?? "—"} · ${task?.routeDecision?.type ?? "BLOCKED"} APPROVED`
    : `${task?.demandRef?.id ?? "INVALID-IMPORT"} · TASK BLOCKED`;
  dom["task-id"].textContent = task?.taskId ?? "—";
  dom["task-consumer"].textContent = `${task?.consumer?.function ?? "—"} · ${task?.consumer?.modelVersion ?? "—"}`;
  dom["task-evaluation"].textContent = target?.mode === "agent_in_loop"
    ? `agent_in_loop · ${target.agentRef}`
    : "scenario_only · reference controller";
  dom["task-route"].textContent = task?.routeDecision?.reasonCode ?? "—";
  dom["evaluation-disclosure"].textContent = target?.mode === "agent_in_loop"
    ? `2D 仅预检 · 权威结论必须绑定 ${target.agentRef} 的 MetaDrive run`
    : "reference-controller execution sanity · 不是 PNC 通过结论";
  const preview = task?.providerSpec?.realSeed?.cameraPreview;
  if (preview) dom["seed-preview"].src = preview;
}

function renderRunnerProfile() {
  const report = state.runnerReport;
  const gap = report?.status !== "COMPLETED";
  dom["runner-profile"].className = `runner-profile ${gap ? "capability-gap" : "ready"}`;
  dom["runner-profile"].innerHTML = `<span>AUTHORITATIVE</span><strong>MetaDrive${report?.runnerProfile?.version ? ` ${report.runnerProfile.version}` : ""}</strong><b>${gap ? "CAPABILITY GAP" : "READY"}</b>`;
}

function runApprovedBatch() {
  if (!state.taskPreflight?.valid) {
    showToast(`任务未通过门禁 · ${state.taskPreflight?.errors?.[0]?.code ?? "TASK_BLOCKED"}`);
    return;
  }
  stopAnimation();
  state.batchPrecheck = runBrowserPrecheck(state.supplyTask);
  state.dataSupplyResult = null;
  renderAll({ skipParameterInputs: true });
  const failed = state.batchPrecheck.failed + state.batchPrecheck.blocked;
  showToast(`6 实例预检完成 · ${state.batchPrecheck.passed} passed${failed ? ` · ${failed} attention` : ""}`);
}

function returnSupplyResult() {
  if (!state.batchPrecheck || !state.runnerReport) return;
  const capabilityGap = state.runnerReport.status === "CAPABILITY_GAP";
  const humanDecision = capabilityGap
    ? { decision: "ACKNOWLEDGE_CAPABILITY_GAP", role: "simulation_engineer", decidedAt: new Date().toISOString() }
    : { decision: "ACCEPT", role: "pnc_owner", decidedAt: new Date().toISOString() };
  try {
    state.dataSupplyResult = buildDataSupplyResult({
      task: state.supplyTask,
      browserPrecheck: state.batchPrecheck,
      authoritativeReport: state.runnerReport,
      humanDecision,
    });
    renderAll({ skipParameterInputs: true });
    showToast(capabilityGap ? "能力缺口已回传 · 未发布资产" : "人工已接受 · 资产已发布");
  } catch (error) {
    showToast(`无法回传 · ${error.message}`);
  }
}

function renderCompilerMode() {
  const remote = state.backend.mode === "remote";
  dom["compiler-mode"].className = `mode-badge ${remote ? "mode-remote" : "mode-mock"}`;
  dom["compiler-mode"].innerHTML = '<span class="status-dot"></span>';
  dom["compiler-mode"].append(document.createTextNode(
    remote ? `${state.backend.model || "Remote"}${state.backend.ready ? "" : " · unavailable"}` : "Deterministic Mock",
  ));
}

async function compileUsingBackend(intent) {
  if (state.backend.mode !== "remote") return compileIntent(intent);
  const response = await fetch("/api/compile", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ intent }),
  });
  const payload = await response.json();
  if (!response.ok) {
    const error = new Error(payload.error?.message || "远程编译失败。");
    error.code = payload.error?.code || "REMOTE_COMPILE_FAILED";
    error.details = payload.error?.details || null;
    throw error;
  }
  return payload;
}

async function compileCurrentIntent() {
  stopAnimation();
  dom["compile-button"].disabled = true;
  dom["compile-button"].firstChild.textContent = "映射中… ";
  dom["compile-state"].textContent = "编译中";
  dom["compile-state"].className = "small-status";
  setCompileError(null);
  try {
    const compilation = await compileUsingBackend(dom["intent-input"].value);
    applyCompilation(compilation);
    const ready = state.taskPreflight?.valid && state.validation.valid;
    dom["compile-state"].textContent = ready ? "预检通过" : state.taskPreflight?.valid ? "场景被阻断" : "任务被阻断";
    dom["compile-state"].className = `small-status ${ready ? "success" : "error"}`;
  } catch (error) {
    state.compilation = null;
    state.scenario = null;
    state.validation = null;
    state.engine = null;
    state.runResult = null;
    state.artifact = null;
    state.runPhase = "blocked";
    setCompileError(error);
    dom["compile-state"].textContent = "编译失败";
    dom["compile-state"].className = "small-status error";
    renderAll();
  } finally {
    dom["compile-button"].disabled = false;
    dom["compile-button"].firstChild.textContent = "映射模板并预检 ";
  }
}

function applyCompilation(compilation) {
  state.compilation = compilation;
  state.scenario = deepClone(compilation.scenario);
  state.dsl = toScenarioDsl(state.scenario);
  state.validation = validateScenario(state.scenario);
  state.engine = state.validation.valid ? new SimulationEngine(state.scenario) : null;
  state.runResult = null;
  state.artifact = null;
  state.runPhase = state.validation.valid ? "ready" : "blocked";
  renderAll();
}

function updateScenarioFromParameters() {
  if (!state.scenario) return;
  stopAnimation();
  const egoSpeedKph = dom["ego-speed"].valueAsNumber;
  const leadSpeedKph = dom["lead-speed"].valueAsNumber;
  const closureStartM = dom["closure-start"].valueAsNumber;
  const triggerDistanceM = dom["trigger-distance"].valueAsNumber;
  const lead = state.scenario.actors.find((actor) => actor.id === "lead-vehicle");
  const cones = state.scenario.actors.find((actor) => actor.id === "closure-cones");

  state.scenario.ego.initial.speedKph = egoSpeedKph;
  lead.initial.speedKph = leadSpeedKph;
  lead.initial.xM = Math.max(52, closureStartM - 27);
  state.scenario.map.closureStartM = closureStartM;
  cones.initial.xM = closureStartM;
  state.scenario.trigger.lessThanM = triggerDistanceM;
  state.scenario.expected.mergeCompletedBeforeXM = closureStartM - 3;
  state.scenario.scenarioId = `SF-WZM-${hashObject({ egoSpeedKph, leadSpeedKph, closureStartM, triggerDistanceM }).toUpperCase()}`;
  state.scenario.coverage.currentVariantId = "edited";

  state.dsl = toScenarioDsl(state.scenario);
  state.validation = validateScenario(state.scenario);
  state.engine = state.validation.valid ? new SimulationEngine(state.scenario) : null;
  state.runResult = null;
  state.artifact = null;
  state.runPhase = state.validation.valid ? "ready" : "blocked";
  const ready = state.taskPreflight?.valid && state.validation.valid;
  dom["compile-state"].textContent = ready ? "参数已验证" : state.taskPreflight?.valid ? "参数被阻断" : "任务被阻断";
  dom["compile-state"].className = `small-status ${ready ? "success" : "error"}`;
  renderAll({ skipParameterInputs: true });
}

function renderParameters() {
  if (!state.scenario) {
    ["ego-speed", "lead-speed", "closure-start", "trigger-distance"].forEach((id) => {
      dom[id].value = "";
      dom[id].disabled = true;
    });
    return;
  }
  const lead = state.scenario.actors.find((actor) => actor.id === "lead-vehicle");
  dom["ego-speed"].value = state.scenario.ego.initial.speedKph;
  dom["lead-speed"].value = lead.initial.speedKph;
  dom["closure-start"].value = state.scenario.map.closureStartM;
  dom["trigger-distance"].value = state.scenario.trigger.lessThanM;
  dom["policy-ttc"].textContent = state.scenario.expected.minTtcS;
  ["ego-speed", "lead-speed", "closure-start", "trigger-distance"].forEach((id) => {
    dom[id].disabled = false;
  });
}

function planStatus(item) {
  if (!state.validation) return item.status;
  const gateByTool = {
    "schema.validate": "schema",
    "map.preflight": "map",
    "physics.preflight": "physics",
    "observability.preflight": "observability",
  };
  if (item.id === "task.preflight") return state.taskPreflight?.valid ? "completed" : "blocked";
  if (gateByTool[item.id]) {
    const gate = state.validation.gates.find((entry) => entry.id === gateByTool[item.id]);
    return gate?.status === "passed" ? "completed" : "blocked";
  }
  if (item.id === "sandbox.execute") {
    if (state.batchPrecheck?.status === "COMPLETED") return "completed";
    if (state.runPhase === "running") return "active";
    return state.validation.valid && state.taskPreflight?.valid ? "queued" : "blocked";
  }
  if (item.id === "metadrive.execute") {
    if (state.runnerReport?.status === "COMPLETED") return "completed";
    if (state.runnerReport?.status === "CAPABILITY_GAP") return "blocked";
    return "queued";
  }
  if (item.id === "human.accept") {
    if (state.dataSupplyResult?.humanDecision) return "completed";
    return state.batchPrecheck ? "active" : "queued";
  }
  if (item.id === "result.package") return state.dataSupplyResult ? "completed" : "queued";
  return item.status;
}

function renderToolPlan() {
  const plan = state.compilation?.toolPlan || [];
  dom["tool-plan"].replaceChildren();
  let completed = 0;
  plan.forEach((item, index) => {
    const status = planStatus(item);
    if (status === "completed") completed += 1;
    const row = document.createElement("li");
    row.className = status;
    const icon = status === "completed" ? "✓" : status === "blocked" ? "!" : String(index + 1);
    row.innerHTML = `<span class="plan-index">${icon}</span><span>${item.label}</span><span class="plan-owner">${item.owner}</span>`;
    dom["tool-plan"].append(row);
  });
  dom["plan-count"].textContent = `${completed} / ${plan.length || 10}`;
}

function objectCard(title, icon, properties, provenance = []) {
  const rows = properties.map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join("");
  const sourceChips = provenance.map((item) => `<span class="provenance-chip">${item}</span>`).join("");
  return `<article class="object-card"><div class="object-card-header"><h3>${title}</h3><span class="object-icon">${icon}</span></div><dl class="property-list">${rows}</dl>${sourceChips ? `<div class="provenance-list">${sourceChips}</div>` : ""}</article>`;
}

function renderStructure() {
  if (!state.scenario) {
    dom["tab-structure"].innerHTML = '<div class="empty-state">编译后显示场景结构</div>';
    dom["scenario-id"].textContent = "—";
    return;
  }
  const scenario = state.scenario;
  const lead = scenario.actors.find((actor) => actor.id === "lead-vehicle");
  dom["scenario-id"].textContent = scenario.scenarioId;
  dom["scenario-id"].title = scenario.scenarioId;
  dom["tab-structure"].innerHTML = [
    objectCard("Scenery", "M", [
      ["道路", "城市主干道"], ["地图", scenario.map.id], ["车道", `${scenario.map.laneCount} × ${scenario.map.laneWidthM}m`], ["封闭点", `${scenario.map.closureStartM}m`],
    ], ["map-catalog", "approved-template"]),
    objectCard("Ego", "E", [
      ["初始车道", `Lane ${scenario.ego.initial.laneIndex}`], ["初速度", `${scenario.ego.initial.speedKph} km/h`], ["行为", "merge_left"], ["目标车道", `Lane ${scenario.ego.targetLaneIndex}`],
    ], [scenario.source.compiler.mode, "bounded-parameter"]),
    objectCard("Dynamic actor", "A", [
      ["对象", "前车"], ["初始位置", `${lead.initial.xM}m`], ["速度", `${lead.initial.speedKph} km/h`], ["行为", "constant_speed"],
    ], ["approved-template"]),
    objectCard("Trigger & Expectation", "✓", [
      ["触发距离", `${scenario.trigger.lessThanM}m`], ["碰撞", `≤ ${scenario.expected.collisionCountMax}`], ["最小 TTC", `≥ ${scenario.expected.minTtcS}s`], ["横向加速度", `≤ ${scenario.expected.maxLateralAccelMps2}m/s²`],
    ], [scenario.expected.policyId]),
  ].join("");
}

function renderValidation() {
  if (!state.validation) {
    dom["validation-summary"].innerHTML = "";
    dom["validation-gates"].innerHTML = '<div class="empty-state">尚未运行预检</div>';
    return;
  }
  const valid = state.validation.valid;
  dom["validation-summary"].className = `gate-summary ${valid ? "" : "blocked"}`;
  dom["validation-summary"].innerHTML = valid
    ? `<strong>4 / 4 门禁通过</strong><span>${state.validation.validatorVersion} · 可进入沙盒</span>`
    : `<strong>${state.validation.errors.length} 个阻断项</strong><span>修正参数后重新验证</span>`;
  dom["validation-gates"].innerHTML = state.validation.gates.map((gate) => {
    const passed = gate.status === "passed";
    const errors = gate.errors.length
      ? `<ul class="gate-errors">${gate.errors.map((error) => `<li>${error.code} · ${error.message}</li>`).join("")}</ul>`
      : "";
    return `<article class="gate-item ${passed ? "" : "blocked"}"><div class="gate-item-header"><span class="gate-check">${passed ? "✓" : "!"}</span><h3>${gate.label} Gate</h3><span>${passed ? "passed" : "blocked"}</span></div>${errors}</article>`;
  }).join("");
}

function renderBatch() {
  const plan = state.concretePlan;
  const report = state.batchPrecheck;
  const runnerById = new Map((state.runnerReport?.concreteRuns ?? []).map((item) => [item.concreteScenarioId, item]));
  if (!plan?.scenarios?.length) {
    dom["batch-content"].innerHTML = '<div class="empty-state">供给任务预检通过后生成 6 个实例</div>';
    return;
  }
  const precheckById = new Map((report?.scenarios ?? []).map((item) => [item.concreteScenarioId, item]));
  dom["batch-content"].innerHTML = plan.scenarios.map((item) => {
    const precheck = precheckById.get(item.concreteScenarioId);
    const runner = runnerById.get(item.concreteScenarioId);
    const stateLabel = precheck?.state ?? "PLANNED";
    const statusClass = stateLabel === "PRECHECK_PASSED" ? "passed" : stateLabel === "PLANNED" ? "" : "blocked";
    const parameters = `closure ${item.parameters.closureStartM}m · cones ${item.parameters.coneSpacingM}m · gap ${item.parameters.targetGapM}m`;
    const runnerState = runner?.state ?? (state.runnerReport?.status === "CAPABILITY_GAP" ? "CAPABILITY_GAP" : "WAITING");
    return `<article class="batch-row"><span class="batch-index">${item.ordinal}</span><div class="batch-copy"><strong>${item.variantId}</strong><span>${parameters}</span><span>MetaDrive · ${runnerState}</span></div><span class="batch-status ${statusClass}">${stateLabel}</span></article>`;
  }).join("");
}

function renderArtifact() {
  const result = state.dataSupplyResult;
  const runner = state.runnerReport;
  const batch = state.batchPrecheck;
  if (result) {
    const asset = result.assetRef;
    dom["artifact-content"].innerHTML = `
      <div class="artifact-hero"><div class="artifact-mark">SF</div><strong>${result.taskId}</strong><span>${result.schemaVersion}</span></div>
      <div class="artifact-row"><span>Status</span><strong>${result.status}</strong></div>
      <div class="artifact-row"><span>Provider</span><strong>${result.provider}</strong></div>
      <div class="artifact-row"><span>2D precheck</span><strong>${result.evidenceSummary.browserPrecheck.passed} / ${result.evidenceSummary.browserPrecheck.planned}</strong></div>
      <div class="artifact-row"><span>MetaDrive runs</span><strong>${result.evidenceSummary.authoritativeRuns}</strong></div>
      <div class="artifact-row"><span>Asset</span><strong>${asset?.id ?? "NOT PUBLISHED"}</strong></div>
      <div class="artifact-row"><span>Human</span><strong>${result.humanDecision.decision}</strong></div>
      <div class="artifact-note">${result.status === "CAPABILITY_GAP" ? "权威执行器没有运行；本回执不包含仿真资产，也不产生 PNC 通过结论。" : result.limitations[0]}</div>`;
    dom["result-action-button"].disabled = true;
    dom["result-action-button"].firstChild.textContent = "已回传 ";
    dom["export-button"].disabled = false;
    return;
  }

  dom["artifact-content"].innerHTML = `
    <div class="artifact-hero"><div class="artifact-mark">SF</div><strong>${state.supplyTask.taskId}</strong><span>data-supply-result/1.0</span></div>
    <div class="artifact-row"><span>Task preflight</span><strong>${state.taskPreflight?.valid ? "PASSED" : "BLOCKED"}</strong></div>
    <div class="artifact-row"><span>2D batch</span><strong>${batch ? `${batch.passed} / ${batch.planned} PRECHECK_PASSED` : "NOT RUN"}</strong></div>
    <div class="artifact-row"><span>Authoritative</span><strong>${runner?.status ?? "UNKNOWN"}</strong></div>
    <div class="artifact-row"><span>Runner</span><strong>MetaDrive</strong></div>
    <div class="artifact-row"><span>Asset</span><strong>NOT PUBLISHED</strong></div>
    <div class="artifact-note">${runner?.status === "CAPABILITY_GAP" ? "当前只能回传 CAPABILITY_GAP；2D 预检不能替代 MetaDrive 权威执行。" : "MetaDrive 完成后仍需人工接受，系统才会发布 SimulationScenarioAsset。"}</div>`;
  dom["result-action-button"].disabled = !batch || !runner;
  dom["result-action-button"].firstChild.textContent = runner?.status === "CAPABILITY_GAP" ? "确认能力缺口并回传 " : "接受并发布资产 ";
  dom["export-button"].disabled = true;
}

function renderSimulationControls() {
  const valid = Boolean(state.taskPreflight?.valid && state.validation?.valid);
  const complete = Boolean(state.runResult);
  dom["run-button"].disabled = !valid || state.playing;
  dom["pause-button"].disabled = !state.playing;
  dom["reset-button"].disabled = !valid || (state.runPhase === "ready" && !complete);
  dom["run-batch-button"].disabled = !state.taskPreflight?.valid;
  const runLabel = state.runPhase === "paused" ? "继续" : complete ? "重跑" : "开始";
  dom["run-button"].querySelector("b").textContent = runLabel;

  let label = "READY";
  let className = "status-ready";
  if (!valid) { label = "BLOCKED"; className = "status-blocked"; }
  else if (state.runPhase === "running") { label = "RUNNING"; className = "status-running"; }
  else if (state.runPhase === "paused") { label = "PAUSED"; className = "status-paused"; }
  else if (complete) {
    const precheckPassed = state.runResult.metrics.outcome === "PASSED";
    label = precheckPassed ? "2D CHECK OK" : "2D ISSUE";
    className = precheckPassed ? "status-passed" : "status-failed";
  }
  dom["run-status"].textContent = label;
  dom["run-status"].className = `run-badge ${className}`;
}

function drawRoundedRect(context, x, y, width, height, radius, fill) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  context.fillStyle = fill;
  context.fill();
}

function drawCanvasPill(context, { x, y, text, background, color, align = "center" }) {
  context.save();
  context.font = "700 12px sans-serif";
  const textWidth = context.measureText(text).width;
  const pillWidth = textWidth + 14;
  const pillHeight = 22;
  const left = align === "left" ? x : x - pillWidth / 2;
  drawRoundedRect(context, left, y, pillWidth, pillHeight, 7, background);
  context.fillStyle = color;
  context.textAlign = align === "left" ? "left" : "center";
  context.textBaseline = "middle";
  context.fillText(text, align === "left" ? left + 7 : x, y + pillHeight / 2 + 0.5);
  context.restore();
}

function drawRoadArrow(context, x, y) {
  context.save();
  context.translate(x, y);
  context.strokeStyle = "rgba(232, 239, 235, .2)";
  context.fillStyle = "rgba(232, 239, 235, .2)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(-14, 0);
  context.lineTo(11, 0);
  context.stroke();
  context.beginPath();
  context.moveTo(11, 0);
  context.lineTo(3, -5);
  context.lineTo(3, 5);
  context.closePath();
  context.fill();
  context.restore();
}

function drawCone(context, x, y) {
  context.save();
  context.fillStyle = "rgba(7, 15, 12, .28)";
  context.beginPath();
  context.ellipse(x + 1, y + 7, 8, 3, 0, 0, Math.PI * 2);
  context.fill();
  drawRoundedRect(context, x - 8, y + 4, 16, 4, 2, "#ba651f");
  context.beginPath();
  context.moveTo(x, y - 10);
  context.lineTo(x - 6, y + 5);
  context.lineTo(x + 6, y + 5);
  context.closePath();
  context.fillStyle = "#ed8f2e";
  context.fill();
  context.beginPath();
  context.moveTo(x - 3.8, y - 1);
  context.lineTo(x + 3.8, y - 1);
  context.lineTo(x + 4.8, y + 1.8);
  context.lineTo(x - 4.8, y + 1.8);
  context.closePath();
  context.fillStyle = "#fff3df";
  context.fill();
  context.restore();
}

function vehicleBodyPath(context, length, width) {
  const halfLength = length / 2;
  const halfWidth = width / 2;
  context.beginPath();
  context.moveTo(-halfLength + 5, -halfWidth);
  context.lineTo(halfLength - 7, -halfWidth);
  context.quadraticCurveTo(halfLength, -halfWidth, halfLength, -halfWidth + 6);
  context.lineTo(halfLength, halfWidth - 6);
  context.quadraticCurveTo(halfLength, halfWidth, halfLength - 7, halfWidth);
  context.lineTo(-halfLength + 5, halfWidth);
  context.quadraticCurveTo(-halfLength, halfWidth, -halfLength, halfWidth - 5);
  context.lineTo(-halfLength, -halfWidth + 5);
  context.quadraticCurveTo(-halfLength, -halfWidth, -halfLength + 5, -halfWidth);
  context.closePath();
}

function drawVehicle(context, { state: actor, x, y, viewportWidth, palette }) {
  const geometry = getVehicleRenderGeometry(actor, viewportWidth);
  const length = geometry.lengthPx;
  const width = geometry.widthPx;
  const heading = getVehicleHeadingRad(actor);

  context.save();
  context.translate(x, y);
  context.rotate(heading);

  context.save();
  context.translate(-1, 4);
  context.shadowColor = "rgba(5, 15, 11, .36)";
  context.shadowBlur = 9;
  vehicleBodyPath(context, length, width);
  context.fillStyle = "rgba(5, 15, 11, .38)";
  context.fill();
  context.restore();

  const wheelLength = Math.max(6, length * 0.14);
  const wheelWidth = 3.5;
  const wheelX = length * 0.25;
  const wheelY = width / 2 + 1;
  context.fillStyle = "#111916";
  for (const axleX of [-wheelX, wheelX]) {
    for (const sideY of [-wheelY, wheelY]) {
      drawRoundedRect(context, axleX - wheelLength / 2, sideY - wheelWidth / 2, wheelLength, wheelWidth, 1.5, "#111916");
    }
  }

  const bodyGradient = context.createLinearGradient(-length / 2, 0, length / 2, 0);
  bodyGradient.addColorStop(0, palette.tail);
  bodyGradient.addColorStop(0.55, palette.body);
  bodyGradient.addColorStop(1, palette.nose);
  vehicleBodyPath(context, length, width);
  context.fillStyle = bodyGradient;
  context.fill();
  context.strokeStyle = palette.stroke;
  context.lineWidth = 1.2;
  context.stroke();

  const cabinX = -length * 0.12;
  const cabinWidth = length * 0.39;
  const cabinHeight = width * 0.64;
  drawRoundedRect(context, cabinX, -cabinHeight / 2, cabinWidth, cabinHeight, 4, palette.cabin);
  context.fillStyle = "rgba(255, 255, 255, .42)";
  context.fillRect(cabinX + cabinWidth * 0.57, -cabinHeight / 2 + 1, 1.2, cabinHeight - 2);

  context.fillStyle = "#e9fff1";
  context.fillRect(length / 2 - 2.5, -width * 0.31, 2.4, width * 0.22);
  context.fillRect(length / 2 - 2.5, width * 0.09, 2.4, width * 0.22);
  context.fillStyle = "#e65f53";
  context.fillRect(-length / 2 + 0.2, -width * 0.31, 2.2, width * 0.2);
  context.fillRect(-length / 2 + 0.2, width * 0.11, 2.2, width * 0.2);

  context.beginPath();
  context.moveTo(length * 0.34, 0);
  context.lineTo(length * 0.24, -3.3);
  context.lineTo(length * 0.24, 3.3);
  context.closePath();
  context.fillStyle = palette.direction;
  context.fill();
  context.restore();

  return geometry;
}

function drawSimulation() {
  const canvas = dom["simulation-canvas"];
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.round(bounds.width * ratio);
  const pixelHeight = Math.round(bounds.height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  const width = bounds.width;
  const height = bounds.height;
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#e9eeeb";
  context.fillRect(0, 0, width, height);

  const scenario = state.scenario;
  if (!scenario) {
    context.fillStyle = "#89958f";
    context.font = "600 13px sans-serif";
    context.textAlign = "center";
    context.fillText("编译场景后显示可执行沙盒", width / 2, height / 2);
    return;
  }

  const viewport = createRoadViewport({ width, height, map: scenario.map });
  const {
    roadTop,
    roadBottom,
    roadHeight,
    roadLeft,
    roadRight,
    worldToScreenX: worldToX,
    worldToScreenY: worldToY,
  } = viewport;

  const canvasBackground = context.createLinearGradient(0, 0, 0, height);
  canvasBackground.addColorStop(0, "#e5ebe7");
  canvasBackground.addColorStop(1, "#f1f4f2");
  context.fillStyle = canvasBackground;
  context.fillRect(0, 0, width, height);

  context.fillStyle = "#c7d0cb";
  context.fillRect(0, roadTop - 8, width, roadHeight + 16);
  const roadGradient = context.createLinearGradient(0, roadTop, 0, roadBottom);
  roadGradient.addColorStop(0, "#34403b");
  roadGradient.addColorStop(0.5, "#29342f");
  roadGradient.addColorStop(1, "#35413c");
  context.fillStyle = roadGradient;
  context.fillRect(0, roadTop, width, roadHeight);

  context.strokeStyle = "rgba(255, 255, 255, .8)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, roadTop + 3);
  context.lineTo(width, roadTop + 3);
  context.moveTo(0, roadBottom - 3);
  context.lineTo(width, roadBottom - 3);
  context.stroke();

  for (const xM of [0, 50, 100, 150]) {
    const x = worldToX(xM);
    context.fillStyle = "#6f7c76";
    context.font = "600 12px sans-serif";
    context.textAlign = "center";
    context.fillText(`${xM}m`, x, roadTop - 14);
    context.strokeStyle = "rgba(94, 107, 101, .32)";
    context.beginPath();
    context.moveTo(x, roadTop - 9);
    context.lineTo(x, roadTop - 5);
    context.stroke();
  }

  context.save();
  context.setLineDash([13, 11]);
  context.strokeStyle = "rgba(236,241,238,.72)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, worldToY(scenario.map.laneWidthM));
  context.lineTo(width, worldToY(scenario.map.laneWidthM));
  context.stroke();
  context.restore();

  for (const laneIndex of [0, 1]) {
    const laneY = worldToY((laneIndex + 0.5) * scenario.map.laneWidthM);
    drawRoadArrow(context, worldToX(65), laneY);
    drawRoadArrow(context, worldToX(145), laneY);
  }

  const closureX = worldToX(scenario.map.closureStartM);
  const closedLaneTop = worldToY(scenario.map.closedLane * scenario.map.laneWidthM);
  const closedLaneBottom = worldToY((scenario.map.closedLane + 1) * scenario.map.laneWidthM);
  context.fillStyle = "rgba(205, 119, 35, .17)";
  context.fillRect(closureX, closedLaneTop, width - closureX, closedLaneBottom - closedLaneTop);
  context.save();
  context.beginPath();
  context.rect(closureX, closedLaneTop, width - closureX, closedLaneBottom - closedLaneTop);
  context.clip();
  context.strokeStyle = "rgba(237, 155, 65, .16)";
  context.lineWidth = 3;
  for (let x = closureX - roadHeight; x < width + roadHeight; x += 22) {
    context.beginPath();
    context.moveTo(x, closedLaneBottom);
    context.lineTo(x + roadHeight, closedLaneTop);
    context.stroke();
  }
  context.restore();

  const triggerX = worldToX(scenario.map.closureStartM - scenario.trigger.lessThanM);
  context.save();
  context.setLineDash([4, 5]);
  context.strokeStyle = "rgba(91, 188, 153, .8)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(triggerX, roadTop);
  context.lineTo(triggerX, roadTop + roadHeight);
  context.stroke();
  context.restore();
  drawCanvasPill(context, {
    x: triggerX + 5,
    y: roadTop + 9,
    text: "TRIGGER",
    background: "rgba(21, 76, 59, .88)",
    color: "#a8ead1",
    align: "left",
  });
  drawCanvasPill(context, {
    x: Math.min(width - 57, closureX + 55),
    y: closedLaneBottom - 31,
    text: `WORK ZONE · ${scenario.map.closureStartM}m`,
    background: "rgba(101, 56, 18, .88)",
    color: "#ffe2b7",
  });

  const cones = scenario.actors.find((actor) => actor.id === "closure-cones");
  for (let index = 0; index < cones.geometry.count; index += 1) {
    const x = worldToX(cones.initial.xM + index * cones.geometry.spacingM);
    const y = worldToY(cones.initial.yM);
    drawCone(context, x, y);
  }

  const snapshot = state.engine?.getSnapshot();
  const egoState = snapshot?.state.ego || {
    xM: scenario.ego.initial.xM,
    yM: scenario.ego.initial.yM,
    speedMps: scenario.ego.initial.speedKph / 3.6,
    lengthM: scenario.ego.dimensions.lengthM,
    widthM: scenario.ego.dimensions.widthM,
  };
  const leadSpec = scenario.actors.find((actor) => actor.id === "lead-vehicle");
  const leadState = snapshot?.state.lead || {
    xM: leadSpec.initial.xM,
    yM: leadSpec.initial.yM,
    speedMps: leadSpec.initial.speedKph / 3.6,
    lengthM: leadSpec.dimensions.lengthM,
    widthM: leadSpec.dimensions.widthM,
  };

  if (state.engine?.trace?.length > 1) {
    context.save();
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    state.engine.trace.forEach((point, index) => {
      const x = worldToX(point.ego.x);
      const y = worldToY(point.ego.y);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.strokeStyle = "rgba(51, 208, 151, .16)";
    context.lineWidth = 8;
    context.stroke();
    context.strokeStyle = "rgba(105, 234, 185, .86)";
    context.lineWidth = 2.5;
    context.stroke();
    context.restore();
  }

  const leadX = worldToX(leadState.xM);
  const leadY = worldToY(leadState.yM);
  const leadGeometry = drawVehicle(context, {
    state: leadState,
    x: leadX,
    y: leadY,
    viewportWidth: width,
    palette: {
      tail: "#355596", body: "#4f77d0", nose: "#6f94e2", stroke: "#9bb7ee",
      cabin: "rgba(202, 224, 239, .82)", direction: "rgba(236, 246, 255, .9)",
    },
  });

  const egoX = worldToX(egoState.xM);
  const egoY = worldToY(egoState.yM);
  const egoGeometry = drawVehicle(context, {
    state: egoState,
    x: egoX,
    y: egoY,
    viewportWidth: width,
    palette: {
      tail: "#176f57", body: "#27ae83", nose: "#50c99d", stroke: "#91e6c5",
      cabin: "rgba(213, 244, 236, .84)", direction: "rgba(235, 255, 247, .94)",
    },
  });

  drawCanvasPill(context, {
    x: Math.min(width - 72, Math.max(72, leadX)),
    y: leadY - leadGeometry.widthPx / 2 - 27,
    text: `LEAD · ${Math.round(toKph(leadState.speedMps))} km/h`,
    background: "rgba(25, 43, 69, .9)",
    color: "#dceaff",
  });
  drawCanvasPill(context, {
    x: Math.min(width - 72, Math.max(72, egoX)),
    y: egoY + egoGeometry.widthPx / 2 + 7,
    text: `EGO · ${Math.round(toKph(egoState.speedMps))} km/h`,
    background: "rgba(15, 66, 51, .92)",
    color: "#c9f7e5",
  });

  drawCanvasPill(context, {
    x: 12,
    y: roadTop + 11,
    text: "LANE 0 · MERGE TARGET",
    background: "rgba(255, 255, 255, .84)",
    color: "#44524c",
    align: "left",
  });
  drawCanvasPill(context, {
    x: 12,
    y: worldToY(scenario.map.laneWidthM) + 11,
    text: "LANE 1 · CLOSED AHEAD",
    background: "rgba(255, 247, 234, .88)",
    color: "#84531f",
    align: "left",
  });

  context.save();
  context.strokeStyle = "rgba(82, 99, 91, .2)";
  context.setLineDash([2, 4]);
  context.beginPath();
  context.moveTo(roadLeft, roadBottom + 17);
  context.lineTo(roadRight, roadBottom + 17);
  context.stroke();
  context.restore();
}

function renderEvents(events) {
  if (!events?.length) {
    dom["event-list"].innerHTML = '<div class="empty-event">等待执行</div>';
    return;
  }
  dom["event-list"].innerHTML = events.slice().reverse().map((event) => {
    const detail = event.xM != null ? `${event.xM}m` : event.distanceToClosureM != null ? `${event.distanceToClosureM}m` : "";
    return `<div class="event-item ${event.type === "COLLISION" ? "collision" : ""}"><span class="event-time">${event.timeS.toFixed(2)}s</span><i class="event-dot"></i><b>${event.label}</b><em>${detail}</em></div>`;
  }).join("");
}

function renderSimulation() {
  drawSimulation();
  const snapshot = state.engine?.getSnapshot();
  const metrics = snapshot?.metrics;
  const timeS = snapshot?.timeS ?? 0;
  const duration = snapshot?.durationS ?? state.scenario?.simulation?.durationS ?? 14;
  dom["sim-time"].textContent = `${Number(timeS).toFixed(2)}s`;
  dom["duration-label"].textContent = `${duration}s`;
  dom["timeline-progress"].style.width = `${Math.min(100, (timeS / duration) * 100)}%`;
  dom["metric-collision"].textContent = metrics?.collisionCount ?? 0;
  dom["metric-ttc"].textContent = metrics?.minTtcS ?? "—";
  dom["metric-lateral"].textContent = (metrics?.maxLateralAccelMps2 ?? 0).toFixed(2);
  dom["metric-merge"].textContent = metrics?.mergeCompleted ? "完成" : "等待";
  dom["metric-merge-detail"].textContent = metrics?.mergeCompletionXM != null ? `${metrics.mergeCompletionXM}m` : "—";
  dom["metric-coverage"].textContent = `${metrics?.coverage?.assertionsPassed ?? 0} / ${metrics?.coverage?.assertionsTotal ?? 4}`;
  dom["metric-variants"].textContent = state.batchPrecheck
    ? `批次 ${state.batchPrecheck.passed} / ${state.batchPrecheck.planned}`
    : `批次 0 / ${state.concretePlan?.planned ?? 6}`;
  dom["trace-digest"].textContent = state.runResult ? `trace ${state.runResult.traceDigest}` : "trace —";
  renderEvents(snapshot?.events || []);
  renderSimulationControls();
}

function stopAnimation() {
  state.playing = false;
  if (state.frameId != null) cancelAnimationFrame(state.frameId);
  state.frameId = null;
}

function animationTick() {
  if (!state.playing || !state.engine) return;
  state.engine.step();
  renderSimulation();
  if (state.engine.complete) {
    stopAnimation();
    state.runResult = state.engine.getRunResult();
    state.artifact = buildScenarioArtifact({
      scenario: state.scenario,
      dsl: state.dsl,
      validation: state.validation,
      run: state.runResult,
    });
    state.runPhase = "completed";
    renderAll({ skipParameterInputs: true });
    showToast(`2D 单例预检完成 · ${state.runResult.metrics.outcome === "PASSED" ? "4/4 断言满足" : "存在断言失败"}`);
    return;
  }
  state.frameId = requestAnimationFrame(animationTick);
}

function startSimulation() {
  if (!state.taskPreflight?.valid || !state.validation?.valid) return;
  if (!state.engine || state.engine.complete) {
    state.engine = new SimulationEngine(state.scenario);
    state.runResult = null;
    state.artifact = null;
  }
  state.playing = true;
  state.runPhase = "running";
  renderToolPlan();
  renderArtifact();
  renderSimulationControls();
  state.frameId = requestAnimationFrame(animationTick);
}

function pauseSimulation() {
  if (!state.playing) return;
  stopAnimation();
  state.runPhase = "paused";
  renderToolPlan();
  renderSimulationControls();
}

function resetSimulation() {
  stopAnimation();
  if (state.validation?.valid) state.engine = new SimulationEngine(state.scenario);
  state.runResult = null;
  state.artifact = null;
  state.runPhase = state.validation?.valid ? "ready" : "blocked";
  renderAll({ skipParameterInputs: true });
}

function exportArtifact() {
  if (!state.dataSupplyResult) return;
  const blob = new Blob([`${JSON.stringify(state.dataSupplyResult, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${state.supplyTask.taskId.toLowerCase()}-result.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast("DataSupplyResult 已导出");
}

function renderAll(options = {}) {
  renderSupplyContext();
  renderRunnerProfile();
  if (!options.skipParameterInputs) renderParameters();
  renderToolPlan();
  renderStructure();
  dom["dsl-output"].textContent = state.dsl || "// 编译后显示 ScenarioSpec DSL";
  renderBatch();
  renderValidation();
  renderArtifact();
  renderSimulation();
}

function bindEvents() {
  dom["compile-button"].addEventListener("click", compileCurrentIntent);
  document.querySelectorAll(".example-chip").forEach((button) => {
    button.addEventListener("click", () => {
      dom["intent-input"].value = examples[button.dataset.example];
      compileCurrentIntent();
    });
  });
  ["ego-speed", "lead-speed", "closure-start", "trigger-distance"].forEach((id) => {
    dom[id].addEventListener("change", updateScenarioFromParameters);
  });
  dom["run-button"].addEventListener("click", startSimulation);
  dom["pause-button"].addEventListener("click", pauseSimulation);
  dom["reset-button"].addEventListener("click", resetSimulation);
  dom["run-batch-button"].addEventListener("click", runApprovedBatch);
  dom["result-action-button"].addEventListener("click", returnSupplyResult);
  dom["export-button"].addEventListener("click", exportArtifact);
  document.querySelectorAll(".tab-button").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".tab-button").forEach((item) => item.classList.toggle("active", item === button));
      document.querySelectorAll(".tab-panel").forEach((panel) => panel.classList.toggle("active", panel.id === `tab-${button.dataset.tab}`));
    });
  });
  window.addEventListener("resize", drawSimulation);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state.playing) pauseSimulation();
  });
}

async function init() {
  initializeSupplyTask(taskFromLocation() || createDemoSupplyTask());
  bindEvents();
  renderAll();
  await Promise.all([loadBackendStatus(), loadRunnerStatus()]);
  await compileCurrentIntent();
  if (state.taskPreflight.valid) runApprovedBatch();
}

init();
