import {
  CompileError,
  compileFromSelection,
  validateSelection,
} from "../src/domain/compiler.js";
import { PARAMETER_BOUNDS, TEMPLATE_ID } from "../src/domain/catalog.js";

export const REQUIRED_REMOTE_MODEL = "MiniMax-M3";

function endpointFromBase(baseUrl) {
  const trimmed = String(baseUrl ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed;
  if (/\/v\d+$/i.test(trimmed)) return `${trimmed}/chat/completions`;
  return `${trimmed}/chat/completions`;
}

export function getRemoteCompilerConfig(env = process.env) {
  const apiKey = env.SCENARIOFORGE_LLM_API_KEY || env.OPENAI_API_KEY || env.LLM_API_KEY || "";
  const baseUrl = env.SCENARIOFORGE_LLM_API_URL || env.OPENAI_BASE_URL || env.LLM_API_URL || "";
  const configuredModel = env.SCENARIOFORGE_LLM_MODEL || env.OPENAI_MODEL || env.LLM_MODEL || REQUIRED_REMOTE_MODEL;
  const modelAllowed = configuredModel.toLowerCase() === REQUIRED_REMOTE_MODEL.toLowerCase();
  return {
    endpoint: endpointFromBase(baseUrl),
    apiKey,
    model: modelAllowed ? configuredModel : REQUIRED_REMOTE_MODEL,
    configuredModel,
    modelAllowed,
    ready: Boolean(apiKey && baseUrl && modelAllowed),
  };
}

function extractJson(content) {
  const text = typeof content === "string" ? content.trim() : "";
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new CompileError("REMOTE_JSON_MISSING", "远程模型没有返回可解析的 JSON 对象。");
  }
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch (error) {
    throw new CompileError("REMOTE_JSON_INVALID", "远程模型 JSON 解析失败。", {
      reason: error.message,
    });
  }
}

function systemPrompt() {
  const bounds = Object.fromEntries(
    Object.entries(PARAMETER_BOUNDS).map(([name, value]) => [name, { min: value.min, max: value.max, default: value.default }]),
  );
  return [
    "You are the constrained intent compiler for ScenarioForge.",
    "The only supported scenario family is a two-lane urban arterial where the right lane closes for roadworks and ego merges left before the closure.",
    "Return exactly one JSON object. Do not return metrics, pass/fail claims, code, prose, markdown, or additional fields.",
    `Allowed templateId: ${TEMPLATE_ID}`,
    `Required parameters and numeric bounds: ${JSON.stringify(bounds)}`,
    "Use the defaults when the user did not explicitly provide a value. Convert Chinese 公里/小时 to km/h and 米 to m without changing the number.",
    'Output shape: {"templateId":"work_zone_lane_merge_v1","parameters":{"egoSpeedKph":42,"leadSpeedKph":24,"closureStartM":85,"triggerDistanceM":45}}',
  ].join("\n");
}

export async function compileWithRemoteModel(intent, options = {}) {
  const config = { ...getRemoteCompilerConfig(), ...options.config };
  if (config.modelAllowed === false || String(config.model ?? "").toLowerCase() !== REQUIRED_REMOTE_MODEL.toLowerCase()) {
    throw new CompileError(
      "REMOTE_MODEL_NOT_ALLOWED",
      `远程编译专项固定使用 ${REQUIRED_REMOTE_MODEL}。`,
      { requiredModel: REQUIRED_REMOTE_MODEL },
    );
  }
  if (!config.ready && !(config.endpoint && config.apiKey && config.model)) {
    throw new CompileError(
      "REMOTE_NOT_CONFIGURED",
      "远程编译未配置完整的服务端 URL、API Key 和模型名。",
    );
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 30000);
  let response;
  try {
    response = await fetch(config.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0,
        max_tokens: 300,
        messages: [
          { role: "system", content: systemPrompt() },
          { role: "user", content: String(intent ?? "") },
        ],
      }),
      signal: controller.signal,
    });
  } catch (error) {
    const message = error.name === "AbortError" ? "远程编译请求超时。" : "远程编译请求失败。";
    throw new CompileError("REMOTE_REQUEST_FAILED", message, { reason: error.message });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new CompileError("REMOTE_HTTP_ERROR", `远程编译返回 HTTP ${response.status}。`, {
      status: response.status,
    });
  }
  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content;
  const selection = validateSelection(extractJson(content));
  return compileFromSelection(intent, selection, {
    mode: "remote",
    name: "Remote Constrained Compiler",
    version: "remote-compiler-adapter/1.0.0",
    model: config.model,
  });
}
