import { ENGINE_VERSION, laneCenter } from "./catalog.js";
import { clamp, hashObject, round, toMps } from "./utils.js";

function quinticSmoothstep(progress) {
  const p = clamp(progress, 0, 1);
  return 10 * p ** 3 - 15 * p ** 4 + 6 * p ** 5;
}

function actorBoxCollision(a, b) {
  return (
    Math.abs(a.xM - b.xM) <= (a.lengthM + b.lengthM) / 2 &&
    Math.abs(a.yM - b.yM) <= (a.widthM + b.widthM) / 2
  );
}

function bumperGap(behind, ahead) {
  return ahead.xM - behind.xM - (behind.lengthM + ahead.lengthM) / 2;
}

function createAssertions(scenario, state) {
  const minTtc = Number.isFinite(state.minTtcS) ? round(state.minTtcS, 2) : null;
  const completionXM = state.mergeCompletionXM == null ? null : round(state.mergeCompletionXM, 2);
  return [
    {
      id: "collision",
      label: "无碰撞",
      actual: state.collisionCount,
      operator: "<=",
      limit: scenario.expected.collisionCountMax,
      passed: state.collisionCount <= scenario.expected.collisionCountMax,
    },
    {
      id: "ttc",
      label: "最小 TTC",
      actual: minTtc,
      operator: ">=",
      limit: scenario.expected.minTtcS,
      passed: minTtc != null && minTtc >= scenario.expected.minTtcS,
    },
    {
      id: "comfort",
      label: "横向加速度",
      actual: round(state.maxLateralAccelMps2, 2),
      operator: "<=",
      limit: scenario.expected.maxLateralAccelMps2,
      passed: state.maxLateralAccelMps2 <= scenario.expected.maxLateralAccelMps2,
    },
    {
      id: "completion",
      label: "封闭点前完成并线",
      actual: completionXM,
      operator: "<=",
      limit: scenario.expected.mergeCompletedBeforeXM,
      passed: state.mergeCompleted && completionXM != null && completionXM <= scenario.expected.mergeCompletedBeforeXM,
    },
  ];
}

export class SimulationEngine {
  constructor(scenario) {
    this.scenario = scenario;
    this.reset();
  }

  reset() {
    const lead = this.scenario.actors.find((actor) => actor.id === "lead-vehicle");
    this.timeS = 0;
    this.stepIndex = 0;
    this.complete = false;
    this.triggered = false;
    this.mergeElapsedS = 0;
    this.mergeStartYM = this.scenario.ego.initial.yM;
    this.laneCrossed = false;
    this.mergeCompleted = false;
    this.mergeCompletionXM = null;
    this.collisionKeys = new Set();
    this.events = [];
    this.trace = [];
    this.state = {
      ego: {
        id: "ego",
        xM: this.scenario.ego.initial.xM,
        yM: this.scenario.ego.initial.yM,
        speedMps: toMps(this.scenario.ego.initial.speedKph),
        longitudinalAccelMps2: 0,
        lateralSpeedMps: 0,
        lateralAccelMps2: 0,
        lengthM: this.scenario.ego.dimensions.lengthM,
        widthM: this.scenario.ego.dimensions.widthM,
      },
      lead: {
        id: lead.id,
        xM: lead.initial.xM,
        yM: lead.initial.yM,
        speedMps: toMps(lead.initial.speedKph),
        longitudinalAccelMps2: 0,
        lateralSpeedMps: 0,
        lateralAccelMps2: 0,
        lengthM: lead.dimensions.lengthM,
        widthM: lead.dimensions.widthM,
      },
      collisionCount: 0,
      minTtcS: Infinity,
      maxLateralAccelMps2: 0,
    };
    this.recordTrace();
    return this.getSnapshot();
  }

  addEvent(type, label, details = {}) {
    this.events.push({
      type,
      label,
      timeS: round(this.timeS, 2),
      ...details,
    });
  }

  updateLongitudinal(dt) {
    const { ego, lead } = this.state;
    const controller = this.scenario.ego.controller;
    let desiredSpeedMps = toMps(this.scenario.ego.initial.speedKph);

    if (this.triggered) {
      desiredSpeedMps = toMps(controller.desiredSpeedKph);
      const gap = bumperGap(ego, lead);
      const safeGapM = Math.max(11, ego.speedMps * 1.45);
      if (gap < safeGapM) {
        desiredSpeedMps = Math.min(
          desiredSpeedMps,
          Math.max(0, lead.speedMps + (gap - safeGapM) * 0.35),
        );
      }
    }

    const acceleration = clamp(
      (desiredSpeedMps - ego.speedMps) * 0.95,
      -controller.maxDecelMps2,
      controller.maxAccelMps2,
    );
    ego.longitudinalAccelMps2 = acceleration;
    ego.speedMps = Math.max(0, ego.speedMps + acceleration * dt);
    ego.xM += ego.speedMps * dt;
    lead.xM += lead.speedMps * dt;
  }

  updateLateral(dt) {
    const ego = this.state.ego;
    const targetY = laneCenter(this.scenario.map, this.scenario.ego.targetLaneIndex);
    const previousY = ego.yM;
    const previousLateralSpeed = ego.lateralSpeedMps;

    if (this.triggered && !this.mergeCompleted) {
      this.mergeElapsedS += dt;
      const progress = clamp(
        this.mergeElapsedS / this.scenario.ego.controller.mergeDurationS,
        0,
        1,
      );
      const pathProgress = quinticSmoothstep(progress);
      ego.yM = this.mergeStartYM + (targetY - this.mergeStartYM) * pathProgress;
      ego.lateralSpeedMps = (ego.yM - previousY) / dt;
      ego.lateralAccelMps2 = (ego.lateralSpeedMps - previousLateralSpeed) / dt;

      const laneBoundaryY = (this.mergeStartYM + targetY) / 2;
      if (!this.laneCrossed && ego.yM <= laneBoundaryY) {
        this.laneCrossed = true;
        this.addEvent("LANE_BOUNDARY_CROSSED", "跨越车道线", { xM: round(ego.xM, 2) });
      }
      if (progress >= 1 || Math.abs(ego.yM - targetY) <= 0.02) {
        ego.yM = targetY;
        ego.lateralSpeedMps = 0;
        ego.lateralAccelMps2 = 0;
        this.mergeCompleted = true;
        this.mergeCompletionXM = ego.xM;
        this.addEvent("MERGE_COMPLETED", "完成并线", { xM: round(ego.xM, 2) });
      }
    } else {
      ego.lateralSpeedMps = 0;
      ego.lateralAccelMps2 = 0;
    }

    this.state.maxLateralAccelMps2 = Math.max(
      this.state.maxLateralAccelMps2,
      Math.abs(ego.lateralAccelMps2),
    );
  }

  updateSafetyMetrics() {
    const { ego, lead } = this.state;
    const lateralOverlap = Math.abs(ego.yM - lead.yM) <= (ego.widthM + lead.widthM) / 2 + 0.15;
    const relativeSpeed = ego.speedMps - lead.speedMps;
    const gapToLead = bumperGap(ego, lead);
    if (lateralOverlap && gapToLead > 0 && relativeSpeed > 0.05) {
      this.state.minTtcS = Math.min(this.state.minTtcS, gapToLead / relativeSpeed);
    }

    const cones = this.scenario.actors.find((actor) => actor.id === "closure-cones");
    const coneLaneY = cones.initial.yM;
    const nearConeLane = Math.abs(ego.yM - coneLaneY) <= ego.widthM / 2 + cones.geometry.radiusM;
    if (nearConeLane && ego.speedMps > 0.05) {
      for (let index = 0; index < cones.geometry.count; index += 1) {
        const coneX = cones.initial.xM + index * cones.geometry.spacingM;
        const gap = coneX - ego.xM - ego.lengthM / 2 - cones.geometry.radiusM;
        if (gap > 0) this.state.minTtcS = Math.min(this.state.minTtcS, gap / ego.speedMps);
      }
    }
  }

  updateCollisions() {
    const { ego, lead } = this.state;
    if (actorBoxCollision(ego, lead) && !this.collisionKeys.has("ego:lead-vehicle")) {
      this.collisionKeys.add("ego:lead-vehicle");
      this.state.collisionCount += 1;
      this.addEvent("COLLISION", "与前车发生碰撞", { actorId: "lead-vehicle" });
    }

    const cones = this.scenario.actors.find((actor) => actor.id === "closure-cones");
    for (let index = 0; index < cones.geometry.count; index += 1) {
      const coneX = cones.initial.xM + index * cones.geometry.spacingM;
      const key = `ego:cone-${index}`;
      const hit =
        Math.abs(ego.xM - coneX) <= ego.lengthM / 2 + cones.geometry.radiusM &&
        Math.abs(ego.yM - cones.initial.yM) <= ego.widthM / 2 + cones.geometry.radiusM;
      if (hit && !this.collisionKeys.has(key)) {
        this.collisionKeys.add(key);
        this.state.collisionCount += 1;
        this.addEvent("COLLISION", "与施工锥桶发生碰撞", { actorId: `cone-${index}` });
      }
    }
  }

  recordTrace() {
    this.trace.push({
      t: round(this.timeS, 3),
      ego: {
        x: round(this.state.ego.xM, 3),
        y: round(this.state.ego.yM, 3),
        v: round(this.state.ego.speedMps, 3),
        ax: round(this.state.ego.longitudinalAccelMps2, 3),
        ay: round(this.state.ego.lateralAccelMps2, 3),
      },
      lead: {
        x: round(this.state.lead.xM, 3),
        y: round(this.state.lead.yM, 3),
        v: round(this.state.lead.speedMps, 3),
      },
    });
  }

  step() {
    if (this.complete) return this.getSnapshot();
    const dt = this.scenario.simulation.fixedTimeStepS;
    const distanceToClosure = this.scenario.map.closureStartM - this.state.ego.xM;
    if (!this.triggered && distanceToClosure <= this.scenario.trigger.lessThanM) {
      this.triggered = true;
      this.mergeStartYM = this.state.ego.yM;
      this.addEvent("TRIGGER_ACTIVATED", "进入并线触发区", {
        distanceToClosureM: round(distanceToClosure, 2),
      });
    }

    this.updateLongitudinal(dt);
    this.updateLateral(dt);
    this.updateSafetyMetrics();
    this.updateCollisions();
    this.timeS = round(this.timeS + dt, 6);
    this.stepIndex += 1;
    this.recordTrace();

    if (this.timeS >= this.scenario.simulation.durationS) {
      this.complete = true;
      this.addEvent("SCENARIO_COMPLETED", "仿真执行完成", { xM: round(this.state.ego.xM, 2) });
    }
    return this.getSnapshot();
  }

  getMetrics() {
    const stateForAssertions = {
      collisionCount: this.state.collisionCount,
      minTtcS: this.state.minTtcS,
      maxLateralAccelMps2: this.state.maxLateralAccelMps2,
      mergeCompleted: this.mergeCompleted,
      mergeCompletionXM: this.mergeCompletionXM,
    };
    const assertions = createAssertions(this.scenario, stateForAssertions);
    const evaluatedAssertions = this.complete ? assertions.length : assertions.filter((item) => item.actual != null).length;
    const passedAssertions = this.complete ? assertions.filter((item) => item.passed).length : 0;
    const outcome = !this.complete
      ? "RUNNING"
      : passedAssertions === assertions.length
        ? "PASSED"
        : "FAILED";
    return {
      outcome,
      collisionCount: this.state.collisionCount,
      minTtcS: Number.isFinite(this.state.minTtcS) ? round(this.state.minTtcS, 2) : null,
      maxLateralAccelMps2: round(this.state.maxLateralAccelMps2, 2),
      mergeCompleted: this.mergeCompleted,
      mergeCompletionXM: this.mergeCompletionXM == null ? null : round(this.mergeCompletionXM, 2),
      assertions,
      coverage: {
        assertionsEvaluated: evaluatedAssertions,
        assertionsTotal: assertions.length,
        assertionsPassed: passedAssertions,
        decisionCoveragePercent: this.complete ? 100 : round((evaluatedAssertions / assertions.length) * 100, 1),
        plannedVariants: this.scenario.coverage.plannedVariants.length,
        executedVariants: this.complete ? 1 : 0,
      },
    };
  }

  getSnapshot() {
    return {
      engineVersion: ENGINE_VERSION,
      timeS: round(this.timeS, 2),
      durationS: this.scenario.simulation.durationS,
      complete: this.complete,
      triggered: this.triggered,
      state: {
        ego: { ...this.state.ego },
        lead: { ...this.state.lead },
      },
      events: this.events.map((event) => ({ ...event })),
      metrics: this.getMetrics(),
    };
  }

  getRunResult() {
    if (!this.complete) return null;
    return {
      runId: `RUN-${hashObject({ scenarioId: this.scenario.scenarioId, seed: this.scenario.simulation.seed, engine: ENGINE_VERSION }).toUpperCase()}`,
      engineVersion: ENGINE_VERSION,
      fixedTimeStepS: this.scenario.simulation.fixedTimeStepS,
      seed: this.scenario.simulation.seed,
      steps: this.stepIndex,
      traceDigest: hashObject(this.trace),
      metrics: this.getMetrics(),
      events: this.events.map((event) => ({ ...event })),
    };
  }
}

export function runScenarioToCompletion(scenario) {
  const engine = new SimulationEngine(scenario);
  const maxSteps = Math.ceil(scenario.simulation.durationS / scenario.simulation.fixedTimeStepS) + 2;
  for (let index = 0; index < maxSteps && !engine.complete; index += 1) {
    engine.step();
  }
  if (!engine.complete) throw new Error("Simulation did not complete within the deterministic step budget.");
  return engine.getRunResult();
}
