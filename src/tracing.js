// Sentry Agent Tracing manual instrumentation (gen_ai spans).
// No credentials, API keys, or personal data are attached to spans:
// only operation names, model name, token counts, latency, error types.
import * as Sentry from "@sentry/node";

export const sentryEnabled = Boolean(process.env.SENTRY_DSN);
if (sentryEnabled) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    tracesSampleRate: 1.0,
    environment: process.env.SENTRY_ENVIRONMENT || "development",
    release: "opportunitylens-ai@1.0.0",
    sendDefaultPii: false,
    beforeSendSpan(span) {
      // Strip anything that looks like a secret or email from attributes.
      for (const [k, v] of Object.entries(span.data || {})) {
        if (typeof v === "string" && /(sk-|api[_-]?key|password|@)/i.test(v)) delete span.data[k];
      }
      return span;
    },
  });
}

// Local trace log mirrors what is sent to Sentry, for offline evidence.
export const traceLog = [];

export async function agentSpan(name, attrs, fn) {
  const start = performance.now();
  const run = async (span) => {
    try {
      if (span) { const ctx = span.spanContext?.(); if (ctx?.traceId && !traceIds.includes(ctx.traceId)) traceIds.push(ctx.traceId); }
      const out = await fn(span);
      traceLog.push({ name, ...attrs, ms: Math.round(performance.now() - start), status: "ok" });
      return out;
    } catch (err) {
      traceLog.push({ name, ...attrs, ms: Math.round(performance.now() - start), status: "error", errorType: err.name });
      if (span) { span.setAttribute("error.type", err.name); }
      throw err;
    }
  };
  if (!sentryEnabled) return run(null);
  return Sentry.startSpan(
    { name, op: attrs["gen_ai.operation.name"] ? `gen_ai.${attrs["gen_ai.operation.name"]}` : "agent", attributes: attrs },
    run
  );
}

export const invokeAgent = (fn) =>
  agentSpan("invoke_agent OpportunityLens", { "gen_ai.operation.name": "invoke_agent", "gen_ai.agent.name": "OpportunityLens" }, fn);

export const toolSpan = (tool, fn) =>
  agentSpan(`execute_tool ${tool}`, { "gen_ai.operation.name": "execute_tool", "gen_ai.tool.name": tool }, fn);

// Wraps a REAL provider chat call. fn must return
// { message, usage: {inputTokens, outputTokens}, responseModel, finishReason }
// with usage taken from the provider response. No token estimation here.
export async function modelSpan(model, provider, fn) {
  return agentSpan(`chat ${model}`, {
    "gen_ai.operation.name": "chat",
    "gen_ai.provider.name": provider,
    "gen_ai.request.model": model,
  }, async (span) => {
    const out = await fn();
    if (span) {
      const attrs = { "gen_ai.response.model": out.responseModel || model };
      if (out.usage?.inputTokens != null) attrs["gen_ai.usage.input_tokens"] = out.usage.inputTokens;
      if (out.usage?.outputTokens != null) attrs["gen_ai.usage.output_tokens"] = out.usage.outputTokens;
      if (out.finishReason) attrs["gen_ai.response.finish_reasons"] = [out.finishReason];
      span.setAttributes(attrs);
    }
    return out;
  });
}

export const traceIds = [];
export async function flushSentry(ms = 10000) { if (!sentryEnabled) return true; return Sentry.flush(ms); }
