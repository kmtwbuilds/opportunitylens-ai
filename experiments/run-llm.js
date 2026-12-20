// Real-LLM experiment: agent fetches the official Sentry challenge page via
// tool call, then evaluates 3 listing texts. Requires GEMINI_API_KEY or
// OPPORTUNITYLENS_LLM_BRIDGE, plus SENTRY_DSN for live traces.
import { writeFile } from "node:fs/promises";
import { analyze, analyzeText, stats } from "../src/analyzer.js";
import { traceIds, flushSentry, sentryEnabled } from "../src/tracing.js";
import { llmConfigured, LLM_MODEL } from "../src/llm.js";

if (!llmConfigured()) { console.error("LLM not configured"); process.exit(2); }
const rows = [];
const t0 = performance.now();
const page = await analyze("https://dev.to/challenges/sentry-2026-12-02");
rows.push({ case: "official Sentry challenge URL (tool fetch)", verdict: page.verdict,
  confidence: page.confidence, tokens: page.tokens, modelCalls: page.modelCalls,
  toolCalls: page.toolCalls, traces: page.traces });
const texts = [
  ["expired + deposit", "Bug bounty $500 USDC, worldwide, AI allowed. Deadline 2025-01-01. A refundable deposit bond is required to submit."],
  ["credits reward", "Win 5000 platform credits. Open worldwide, AI-assisted work allowed. Deadline 2027-03-01. Payout in credits only."],
  ["clean direct job", "Fixed-price automation job $200 paid via USDC on acceptance. Open to Indonesia, remote async, AI-assisted work allowed. Deadline 2027-02-01. No fees."],
];
for (const [name, text] of texts) {
  const r = await analyzeText(text);
  rows.push({ case: name, verdict: r.verdict, confidence: r.confidence, tokens: r.tokens,
    modelCalls: r.modelCalls, toolCalls: r.toolCalls, traces: r.traces });
}
const flushed = await flushSentry(15000);
const summary = { date: new Date().toISOString(), model: LLM_MODEL, sentryEnabled, flushed,
  environment: process.env.SENTRY_ENVIRONMENT || null,
  totalLatencyMs: Math.round(performance.now() - t0), fetchStats: stats,
  traceIds: [...traceIds], rows };
await writeFile(new URL("./results-llm.json", import.meta.url), JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ model: LLM_MODEL, sentryEnabled, flushed,
  totalLatencyMs: summary.totalLatencyMs, traceIds: summary.traceIds,
  rows: rows.map(r => ({ case: r.case, verdict: r.verdict, tokens: r.tokens,
    modelCalls: r.modelCalls, toolCalls: r.toolCalls,
    spans: r.traces.map(t => `${t.name} ${t.ms}ms`) })) }, null, 2));
