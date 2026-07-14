import { DSL_VERSION, PRODUCT_VERSION } from "./catalog.js";
import { hashObject } from "./utils.js";

export function buildScenarioArtifact({ scenario, dsl, validation, run }) {
  if (!validation?.valid) {
    throw new Error("A blocked scenario cannot be exported as an executable artifact.");
  }
  if (!run || !["PASSED", "FAILED"].includes(run.metrics?.outcome)) {
    throw new Error("A completed simulation run is required before export.");
  }

  const payload = {
    artifactVersion: "scenario-artifact/1.0",
    product: { name: "ScenarioForge", version: PRODUCT_VERSION },
    scenario,
    dsl: { language: DSL_VERSION, source: dsl },
    validation,
    run,
    disclosure: {
      executionScope: "deterministic-browser-2d-sandbox",
      safetyClaimAllowed: false,
      statement: "结果仅适用于当前 ScenarioSpec、简化运动学引擎与固定评测策略，不代表真实道路安全。",
    },
  };
  return {
    artifactId: `SFA-${hashObject(payload).toUpperCase()}`,
    ...payload,
  };
}
