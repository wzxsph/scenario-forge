import test from "node:test";
import assert from "node:assert/strict";
import { getRemoteCompilerConfig } from "../server/remote-compiler.mjs";

test("remote compiler accepts the approved OPENAI_* server aliases", () => {
  const config = getRemoteCompilerConfig({
    OPENAI_API_KEY: "test-only-redacted-value",
    OPENAI_BASE_URL: "https://example.invalid/v1",
    OPENAI_MODEL: "example-model",
  });
  assert.equal(config.ready, true);
  assert.equal(config.endpoint, "https://example.invalid/v1/chat/completions");
  assert.equal(config.model, "example-model");
});

test("remote compiler reports not ready when a credential component is absent", () => {
  const config = getRemoteCompilerConfig({
    OPENAI_BASE_URL: "https://example.invalid/v1",
    OPENAI_MODEL: "example-model",
  });
  assert.equal(config.ready, false);
  assert.equal(config.apiKey, "");
});
