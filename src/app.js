import { buildScenarioArtifact } from "./domain/artifact.js";
import { compileIntent } from "./domain/compiler.js";
import { toScenarioDsl } from "./domain/dsl.js";
import { SimulationEngine } from "./domain/simulator.js";
import { deepClone, hashObject, round, toKph } from "./domain/utils.js";
import { validateScenario } from "./domain/validator.js";

const examples = {
  baseline: "测试城市主干道施工区右车道封闭：自车以 42 km/h 行驶，前车以 24 km/h 行驶，封闭点在 85 米，提前 45 米开始并线。",
  fast: "施工区车道收窄测试：自车以 50 km/h 行驶，前车以 28 km/h 行驶，施工区起点在 100 米，提前 55 米并线。",
  tight: "验证锥桶封闭前平稳并线：自车以 35 km/h 行驶，前车以 18 km/h 行驶，锥桶起点在 75 米，提前 45 米触发。",
};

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
  ].map((id) => [id, document.getElementById(id)]),
);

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
  dom["compile-button"].firstChild.textContent = "编译中… ";
  dom["compile-state"].textContent = "编译中";
  dom["compile-state"].className = "small-status";
  setCompileError(null);
  try {
    const compilation = await compileUsingBackend(dom["intent-input"].value);
    applyCompilation(compilation);
    dom["compile-state"].textContent = state.validation.valid ? "预检通过" : "预检阻断";
    dom["compile-state"].className = `small-status ${state.validation.valid ? "success" : "error"}`;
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
    dom["compile-button"].firstChild.textContent = "编译并预检 ";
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
  dom["compile-state"].textContent = state.validation.valid ? "参数已验证" : "参数被阻断";
  dom["compile-state"].className = `small-status ${state.validation.valid ? "success" : "error"}`;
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
  };
  if (gateByTool[item.id]) {
    const gate = state.validation.gates.find((entry) => entry.id === gateByTool[item.id]);
    return gate?.status === "passed" ? "completed" : "blocked";
  }
  if (item.id === "sandbox.execute") {
    if (state.runPhase === "running") return "active";
    if (state.runResult) return "completed";
    return state.validation.valid ? "queued" : "blocked";
  }
  if (item.id === "artifact.package") return state.artifact ? "completed" : "queued";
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
  dom["plan-count"].textContent = `${completed} / ${plan.length || 7}`;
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

function renderArtifact() {
  if (!state.artifact) {
    const message = state.validation?.valid ? "完成一次仿真后生成可导出 artifact" : "预检通过后才能执行与导出";
    dom["artifact-content"].innerHTML = `<div class="empty-state">${message}</div>`;
    dom["export-button"].disabled = true;
    return;
  }
  const artifact = state.artifact;
  dom["artifact-content"].innerHTML = `
    <div class="artifact-hero"><div class="artifact-mark">SF</div><strong>${artifact.artifactId}</strong><span>scenario-artifact/1.0</span></div>
    <div class="artifact-row"><span>Scenario</span><strong>${artifact.scenario.scenarioId}</strong></div>
    <div class="artifact-row"><span>Compiler</span><strong>${artifact.scenario.source.compiler.mode}</strong></div>
    <div class="artifact-row"><span>Validator</span><strong>${artifact.validation.validatorVersion}</strong></div>
    <div class="artifact-row"><span>Engine</span><strong>${artifact.run.engineVersion}</strong></div>
    <div class="artifact-row"><span>Trace</span><strong>${artifact.run.traceDigest}</strong></div>
    <div class="artifact-row"><span>Outcome</span><strong>${artifact.run.metrics.outcome}</strong></div>
    <div class="artifact-note">${artifact.disclosure.statement}</div>`;
  dom["export-button"].disabled = false;
}

function renderSimulationControls() {
  const valid = Boolean(state.validation?.valid);
  const complete = Boolean(state.runResult);
  dom["run-button"].disabled = !valid || state.playing;
  dom["pause-button"].disabled = !state.playing;
  dom["reset-button"].disabled = !valid || (state.runPhase === "ready" && !complete);
  const runLabel = state.runPhase === "paused" ? "继续" : complete ? "重跑" : "开始";
  dom["run-button"].querySelector("b").textContent = runLabel;

  let label = "READY";
  let className = "status-ready";
  if (!valid) { label = "BLOCKED"; className = "status-blocked"; }
  else if (state.runPhase === "running") { label = "RUNNING"; className = "status-running"; }
  else if (state.runPhase === "paused") { label = "PAUSED"; className = "status-paused"; }
  else if (complete) {
    label = state.runResult.metrics.outcome;
    className = label === "PASSED" ? "status-passed" : "status-failed";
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

  const roadTop = height * 0.22;
  const roadHeight = height * 0.56;
  const worldRoadWidth = scenario.map.laneCount * scenario.map.laneWidthM;
  const worldToX = (value) => 22 + (value / scenario.map.lengthM) * (width - 44);
  const worldToY = (value) => roadTop + (value / worldRoadWidth) * roadHeight;

  context.fillStyle = "#2d3934";
  context.fillRect(0, roadTop, width, roadHeight);
  context.fillStyle = "#bac5bf";
  context.fillRect(0, roadTop - 5, width, 5);
  context.fillRect(0, roadTop + roadHeight, width, 5);

  context.save();
  context.setLineDash([13, 11]);
  context.strokeStyle = "rgba(236,241,238,.72)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, worldToY(scenario.map.laneWidthM));
  context.lineTo(width, worldToY(scenario.map.laneWidthM));
  context.stroke();
  context.restore();

  const closureX = worldToX(scenario.map.closureStartM);
  const closedLaneTop = worldToY(scenario.map.closedLane * scenario.map.laneWidthM);
  const closedLaneBottom = worldToY((scenario.map.closedLane + 1) * scenario.map.laneWidthM);
  context.fillStyle = "rgba(205, 119, 35, .17)";
  context.fillRect(closureX, closedLaneTop, width - closureX, closedLaneBottom - closedLaneTop);

  const triggerX = worldToX(scenario.map.closureStartM - scenario.trigger.lessThanM);
  context.save();
  context.setLineDash([4, 5]);
  context.strokeStyle = "rgba(91, 188, 153, .8)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(triggerX, roadTop);
  context.lineTo(triggerX, roadTop + roadHeight);
  context.stroke();
  context.fillStyle = "#8ed5bc";
  context.font = "700 11px sans-serif";
  context.fillText("TRIGGER", triggerX + 5, roadTop + 14);
  context.restore();

  const cones = scenario.actors.find((actor) => actor.id === "closure-cones");
  for (let index = 0; index < cones.geometry.count; index += 1) {
    const x = worldToX(cones.initial.xM + index * cones.geometry.spacingM);
    const y = worldToY(cones.initial.yM);
    context.beginPath();
    context.moveTo(x, y - 7);
    context.lineTo(x - 6, y + 6);
    context.lineTo(x + 6, y + 6);
    context.closePath();
    context.fillStyle = "#e49336";
    context.fill();
    context.fillStyle = "#fff1da";
    context.fillRect(x - 3.5, y, 7, 2);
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
    context.beginPath();
    state.engine.trace.forEach((point, index) => {
      const x = worldToX(point.ego.x);
      const y = worldToY(point.ego.y);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.strokeStyle = "rgba(83, 210, 163, .5)";
    context.lineWidth = 3;
    context.stroke();
  }

  const carWidthPx = Math.max(17, worldToX(egoState.lengthM) - worldToX(0));
  const carHeightPx = Math.max(13, (egoState.widthM / worldRoadWidth) * roadHeight);
  const leadX = worldToX(leadState.xM) - carWidthPx / 2;
  const leadY = worldToY(leadState.yM) - carHeightPx / 2;
  drawRoundedRect(context, leadX, leadY, carWidthPx, carHeightPx, 4, "#476bc0");
  context.fillStyle = "rgba(255,255,255,.5)";
  context.fillRect(leadX + carWidthPx * .25, leadY + 2, carWidthPx * .28, carHeightPx - 4);

  const egoX = worldToX(egoState.xM) - carWidthPx / 2;
  const egoY = worldToY(egoState.yM) - carHeightPx / 2;
  drawRoundedRect(context, egoX, egoY, carWidthPx, carHeightPx, 4, "#2eae83");
  context.fillStyle = "rgba(255,255,255,.65)";
  context.fillRect(egoX + carWidthPx * .25, egoY + 2, carWidthPx * .28, carHeightPx - 4);

  context.font = "700 11px sans-serif";
  context.textAlign = "center";
  context.fillStyle = "#dce8e3";
  context.fillText(`LEAD · ${Math.round(toKph(leadState.speedMps))}`, worldToX(leadState.xM), leadY - 7);
  context.fillStyle = "#b8f0da";
  context.fillText(`EGO · ${Math.round(toKph(egoState.speedMps))}`, worldToX(egoState.xM), egoY + carHeightPx + 14);

  context.textAlign = "left";
  context.fillStyle = "#77847e";
  context.font = "600 11px sans-serif";
  context.fillText("Lane 0 · merge target", 12, roadTop + 15);
  context.fillText("Lane 1 · closed", 12, worldToY(scenario.map.laneWidthM) + 15);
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
  dom["metric-variants"].textContent = `实例 ${metrics?.coverage?.executedVariants ?? 0} / ${metrics?.coverage?.plannedVariants ?? 6}`;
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
    showToast(`执行完成 · ${state.runResult.metrics.outcome}`);
    return;
  }
  state.frameId = requestAnimationFrame(animationTick);
}

function startSimulation() {
  if (!state.validation?.valid) return;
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
  if (!state.artifact) return;
  const blob = new Blob([`${JSON.stringify(state.artifact, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${state.scenario.scenarioId.toLowerCase()}-artifact.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast("Scenario artifact 已导出");
}

function renderAll(options = {}) {
  if (!options.skipParameterInputs) renderParameters();
  renderToolPlan();
  renderStructure();
  dom["dsl-output"].textContent = state.dsl || "// 编译后显示 ScenarioSpec DSL";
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
  bindEvents();
  renderAll();
  await loadBackendStatus();
  await compileCurrentIntent();
}

init();
