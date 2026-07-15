import { PARAMETER_BOUNDS } from "../src/domain/catalog.js";
import { CompileError } from "../src/domain/compiler.js";
import { getRemoteCompilerConfig, REQUIRED_REMOTE_MODEL } from "./remote-compiler.mjs";

export const ASSISTANT_OPERATIONS = Object.freeze(["REPAIR_VALIDATION", "CLUSTER_FAILURES"]);

function extractJson(content) {
  const text = typeof content === "string" ? content.trim() : "";
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new CompileError("REMOTE_JSON_MISSING", "MiniMax-M3 没有返回 JSON 对象。");
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch (error) {
    throw new CompileError("REMOTE_JSON_INVALID", "MiniMax-M3 JSON 解析失败。", { reason: error.message });
  }
}

function exactKeys(value, allowed, path, errors) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    errors.push(`${path} must be an object`);
    return;
  }
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) errors.push(`${path} contains unregistered field: ${key}`);
  }
}

export function validateAssistantCandidate(candidate, request) {
  const errors = [];
  exactKeys(candidate, ["operation", request.operation === "REPAIR_VALIDATION" ? "suggestions" : "clusters"], "$", errors);
  if (candidate?.operation !== request.operation || !ASSISTANT_OPERATIONS.includes(candidate?.operation)) {
    errors.push("operation mismatch");
  }
  if (request.operation === "REPAIR_VALIDATION") {
    if (!Array.isArray(candidate?.suggestions) || candidate.suggestions.length > 4) {
      errors.push("suggestions must be an array with at most 4 items");
    }
    for (const [index, suggestion] of (candidate?.suggestions ?? []).entries()) {
      exactKeys(suggestion, ["parameter", "value", "reasonCode"], `suggestions[${index}]`, errors);
      const bounds = PARAMETER_BOUNDS[suggestion.parameter];
      if (!bounds) errors.push(`suggestions[${index}].parameter is not registered`);
      if (!Number.isFinite(suggestion.value) || (bounds && (suggestion.value < bounds.min || suggestion.value > bounds.max))) {
        errors.push(`suggestions[${index}].value is outside the approved bounds`);
      }
      if (!request.allowedReasonCodes?.includes(suggestion.reasonCode)) {
        errors.push(`suggestions[${index}].reasonCode is not present in deterministic errors`);
      }
    }
  }
  if (request.operation === "CLUSTER_FAILURES") {
    if (!Array.isArray(candidate?.clusters)) errors.push("clusters must be an array");
    const allowedIds = new Set(request.failures?.map((item) => item.id));
    const allowedCodes = new Set(request.failures?.map((item) => item.code));
    const seen = new Set();
    for (const [index, cluster] of (candidate?.clusters ?? []).entries()) {
      exactKeys(cluster, ["clusterId", "memberIds", "deterministicCode", "summary"], `clusters[${index}]`, errors);
      if (!/^CLUSTER[-_][1-9][0-9]*$/i.test(cluster.clusterId ?? "")) errors.push(`clusters[${index}].clusterId is invalid`);
      if (!allowedCodes.has(cluster.deterministicCode)) errors.push(`clusters[${index}].deterministicCode is invented`);
      if (!Array.isArray(cluster.memberIds) || cluster.memberIds.length === 0) errors.push(`clusters[${index}].memberIds is empty`);
      for (const id of cluster.memberIds ?? []) {
        if (!allowedIds.has(id)) errors.push(`clusters[${index}] contains unknown member: ${id}`);
        if (seen.has(id)) errors.push(`failure appears in multiple clusters: ${id}`);
        seen.add(id);
        const failure = request.failures.find((item) => item.id === id);
        if (failure?.code !== cluster.deterministicCode) errors.push(`cluster code does not match member: ${id}`);
      }
      if (typeof cluster.summary !== "string" || cluster.summary.length > 160) errors.push(`clusters[${index}].summary is invalid`);
    }
    for (const id of allowedIds) if (!seen.has(id)) errors.push(`failure was dropped: ${id}`);
  }
  return { valid: errors.length === 0, errors };
}

export function buildMockAssistantCandidate(request) {
  if (request.operation === "REPAIR_VALIDATION") {
    return { operation: request.operation, suggestions: [] };
  }
  const grouped = new Map();
  for (const failure of request.failures ?? []) {
    if (!grouped.has(failure.code)) grouped.set(failure.code, []);
    grouped.get(failure.code).push(failure.id);
  }
  return {
    operation: request.operation,
    clusters: [...grouped.entries()].map(([code, memberIds], index) => ({
      clusterId: `CLUSTER-${index + 1}`,
      memberIds,
      deterministicCode: code,
      summary: `由确定性错误码 ${code} 聚合的失败实例。`,
    })),
  };
}

function promptFor(request) {
  if (request.operation === "REPAIR_VALIDATION") {
    return [
      "Return one JSON object with exactly operation and suggestions.",
      "Each suggestion may contain only parameter, value, reasonCode.",
      `Approved parameter bounds: ${JSON.stringify(PARAMETER_BOUNDS)}`,
      `Allowed deterministic reason codes: ${JSON.stringify(request.allowedReasonCodes ?? [])}`,
      "Return no metrics, run states, pass/fail claims, assets, prose or markdown.",
    ].join("\n");
  }
  return [
    "Return one JSON object with exactly operation and clusters.",
    "Each cluster may contain only clusterId, memberIds, deterministicCode, summary.",
    "clusterId must match CLUSTER-1, CLUSTER-2, and so on.",
    "Use every supplied failure ID exactly once and never change its deterministic code.",
    "Return no root cause claims, metrics, pass/fail changes, assets, prose or markdown.",
  ].join("\n");
}

export async function assistWithMiniMaxM3(request, options = {}) {
  if (!ASSISTANT_OPERATIONS.includes(request?.operation)) {
    throw new CompileError("ASSISTANT_OPERATION_UNSUPPORTED", "AI 辅助操作不在批准闭集中。");
  }
  const config = { ...getRemoteCompilerConfig(), ...options.config };
  if (!config.ready || String(config.model).toLowerCase() !== REQUIRED_REMOTE_MODEL.toLowerCase()) {
    throw new CompileError("REMOTE_NOT_CONFIGURED", `${REQUIRED_REMOTE_MODEL} 服务端专项未就绪。`);
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 30000);
  let response;
  try {
    response = await fetch(config.endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model: config.model,
        temperature: 0,
        max_tokens: 500,
        messages: [
          { role: "system", content: promptFor(request) },
          { role: "user", content: JSON.stringify(request) },
        ],
      }),
      signal: controller.signal,
    });
  } catch (error) {
    throw new CompileError("REMOTE_REQUEST_FAILED", error.name === "AbortError" ? "MiniMax-M3 请求超时。" : "MiniMax-M3 请求失败。", { reason: error.message });
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) throw new CompileError("REMOTE_HTTP_ERROR", `MiniMax-M3 返回 HTTP ${response.status}。`);
  const payload = await response.json();
  const candidate = extractJson(payload?.choices?.[0]?.message?.content);
  const validation = validateAssistantCandidate(candidate, request);
  if (!validation.valid) throw new CompileError("REMOTE_SCHEMA_CLOSED", "MiniMax-M3 辅助结果未通过闭集校验。", { errors: validation.errors });
  return candidate;
}
