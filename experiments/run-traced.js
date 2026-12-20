import { readFile, writeFile } from "node:fs/promises";
import { reason, fetchSource, stats } from "../src/analyzer.js";
import { invokeAgent, toolSpan, modelSpan, traceLog, traceIds, flushSentry, sentryEnabled } from "../src/tracing.js";
const mode = process.argv[2] || "fixed"; // baseline|fixed|extra
const file = mode === "extra" ? "./scenarios-extra.json" : "./scenarios.json";
const scenarios = JSON.parse(await readFile(new URL(file, import.meta.url)));
const now = new Date("2026-12-20T00:00:00Z");
let pass = 0; const rows = [];
for (const s of scenarios) {
  traceLog.length = 0;
  const t0 = performance.now();
  const { result, inputTokens, outputTokens } = await invokeAgent(async () =>
    modelSpan("opportunitylens-rules-v1", s.text, async () => reason(s.text, now, { legacy: mode === "baseline" })));
  const ok = result.verdict === s.expect; if (ok) pass++;
  rows.push({ name: s.name, expect: s.expect, got: result.verdict, confidence: result.confidence,
    inputTokens, outputTokens, latencyMs: Math.round(performance.now() - t0), ok,
    spans: traceLog.map(x => ({ name: x.name, ms: x.ms, status: x.status })) });
}
if (mode === "fixed") {
  const url = "https://dev.to/challenges/sentry-2026-12-02";
  await invokeAgent(async () => { await toolSpan("fetch_official_source", () => fetchSource(url)); await toolSpan("fetch_official_source", () => fetchSource(url)); });
}
const flushed = await flushSentry(15000);
const summary = { date: new Date().toISOString(), mode, environment: process.env.SENTRY_ENVIRONMENT || null,
  sentryEnabled, flushed, scenarios: scenarios.length, passed: pass, accuracy: pass / scenarios.length,
  totalInputTokens: rows.reduce((a,r)=>a+r.inputTokens,0), totalOutputTokens: rows.reduce((a,r)=>a+r.outputTokens,0),
  avgLatencyMs: Math.round(rows.reduce((a,r)=>a+r.latencyMs,0)/rows.length),
  fetchStats: stats, traceIds: [...traceIds], rows };
await writeFile(new URL(`./results-${mode}-traced.json`, import.meta.url), JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ mode, sentryEnabled, flushed, scenarios: scenarios.length, passed: pass,
  totalInputTokens: summary.totalInputTokens, totalOutputTokens: summary.totalOutputTokens,
  avgLatencyMs: summary.avgLatencyMs, fetchStats: stats, traceCount: traceIds.length, traceIds }, null, 2));
