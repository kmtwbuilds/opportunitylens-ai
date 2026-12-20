// Real LLM transport. Two supported routes, both call the same Gemini
// OpenAI-compatible chat-completions API and return provider usage:
// 1. GEMINI_API_KEY set -> direct HTTPS call (what judges/users run).
// 2. OPPORTUNITYLENS_LLM_BRIDGE=/path/to/executable -> local credential
//    bridge (stdin/stdout JSON) for environments where the key lives in a
//    credential vault and must never enter this process. The bridge makes
//    the identical provider call; it is not a simulator.
import { spawn } from "node:child_process";

export const LLM_MODEL = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
export const LLM_PROVIDER = "google";

export function llmConfigured() {
  return Boolean(process.env.GEMINI_API_KEY || process.env.OPPORTUNITYLENS_LLM_BRIDGE);
}

async function directCall(payload) {
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(60000),
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.GEMINI_API_KEY}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}: ${data?.error?.message || "request failed"}`);
  return data;
}

function bridgeCall(payload) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.OPPORTUNITYLENS_LLM_BRIDGE, [], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "";
    child.stdout.on("data", (c) => (out += c));
    child.stderr.on("data", (c) => (err += c));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(`LLM bridge exited ${code}: ${err.slice(0, 300)}`));
      try { resolve(JSON.parse(out)); } catch { reject(new Error("LLM bridge returned non-JSON output")); }
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

// Returns { message, usage: {inputTokens, outputTokens}, responseModel, finishReason }
// usage comes from the provider response, never estimated here.
export async function chatCompletion(messages, tools) {
  if (!llmConfigured()) {
    throw new Error("LLM not configured: set GEMINI_API_KEY (free tier) or OPPORTUNITYLENS_LLM_BRIDGE");
  }
  const payload = { model: LLM_MODEL, messages, temperature: 0 };
  if (tools?.length) { payload.tools = tools; payload.tool_choice = "auto"; }
  const data = process.env.GEMINI_API_KEY ? await directCall(payload) : await bridgeCall(payload);
  const choice = data.choices?.[0];
  if (!choice?.message) throw new Error("Gemini API returned no choice");
  return {
    message: choice.message,
    finishReason: choice.finish_reason ?? null,
    responseModel: data.model || LLM_MODEL,
    usage: {
      inputTokens: data.usage?.prompt_tokens ?? null,
      outputTokens: data.usage?.completion_tokens ?? null,
    },
  };
}
