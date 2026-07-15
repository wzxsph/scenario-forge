import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { sha256Hex, sha256Object, stableStringify } from "../src/domain/utils.js";

test("browser-safe SHA-256 matches the platform implementation", () => {
  assert.equal(sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  const value = { taskId: "TASK-SF-WZ-001", runs: [1, 2, 3] };
  const expected = createHash("sha256").update(stableStringify(value)).digest("hex");
  assert.equal(sha256Object(value), expected);
});
