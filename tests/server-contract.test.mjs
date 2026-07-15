import test from "node:test";
import assert from "node:assert/strict";
import { getRemoteCompilerConfig, REQUIRED_REMOTE_MODEL } from "../server/remote-compiler.mjs";

test("remote compiler accepts the approved OPENAI_* server aliases", () => {
  const config = getRemoteCompilerConfig({
    OPENAI_API_KEY: "test-only-redacted-value",
    OPENAI_BASE_URL: "https://example.invalid/v1",
    OPENAI_MODEL: "minimax-m3",
  });
  assert.equal(config.ready, true);
  assert.equal(config.endpoint, "https://example.invalid/v1/chat/completions");
  assert.equal(config.model, "minimax-m3");
  assert.equal(config.modelAllowed, true);
});

test("remote compiler reports not ready when a credential component is absent", () => {
  const config = getRemoteCompilerConfig({
    OPENAI_BASE_URL: "https://example.invalid/v1",
    OPENAI_MODEL: REQUIRED_REMOTE_MODEL,
  });
  assert.equal(config.ready, false);
  assert.equal(config.apiKey, "");
});

test("remote compiler rejects any model outside the MiniMax-M3 lock", () => {
  const config = getRemoteCompilerConfig({
    OPENAI_API_KEY: "test-only-redacted-value",
    OPENAI_BASE_URL: "https://example.invalid/v1",
    OPENAI_MODEL: "another-model",
  });
  assert.equal(config.ready, false);
  assert.equal(config.modelAllowed, false);
  assert.equal(config.model, REQUIRED_REMOTE_MODEL);
});
