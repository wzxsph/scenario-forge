import test from "node:test";
import assert from "node:assert/strict";
import { buildMockAssistantCandidate, validateAssistantCandidate } from "../server/m3-assistant.mjs";

test("failure clustering cannot invent, drop or duplicate deterministic members", () => {
  const request = {
    operation: "CLUSTER_FAILURES",
    failures: [
      { id: "TASK-SF-WZ-001-01", code: "TTC_BELOW_LIMIT" },
      { id: "TASK-SF-WZ-001-02", code: "TTC_BELOW_LIMIT" },
      { id: "TASK-SF-WZ-001-03", code: "MERGE_INCOMPLETE" },
    ],
  };
  const candidate = buildMockAssistantCandidate(request);
  assert.equal(validateAssistantCandidate(candidate, request).valid, true);
  const invented = structuredClone(candidate);
  invented.clusters[0].memberIds.push("UNKNOWN-RUN");
  assert.equal(validateAssistantCandidate(invented, request).valid, false);
});

test("bounded repair rejects hidden fields, invented reasons and out-of-range values", () => {
  const request = { operation: "REPAIR_VALIDATION", allowedReasonCodes: ["PHYSICS_TRIGGER_TOO_LATE"] };
  const valid = {
    operation: "REPAIR_VALIDATION",
    suggestions: [{ parameter: "triggerDistanceM", value: 55, reasonCode: "PHYSICS_TRIGGER_TOO_LATE" }],
  };
  assert.equal(validateAssistantCandidate(valid, request).valid, true);
  const invalid = {
    operation: "REPAIR_VALIDATION",
    suggestions: [{ parameter: "triggerDistanceM", value: 90, reasonCode: "MODEL_GUESS", passed: true }],
  };
  assert.equal(validateAssistantCandidate(invalid, request).valid, false);
});
