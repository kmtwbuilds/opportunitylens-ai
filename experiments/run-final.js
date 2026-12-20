// Final validation: 30 known scenarios + 10 unseen, real Gemini calls,
// Sentry traces per scenario. Usage:
//   SENTRY_DSN=... SENTRY_ENVIRONMENT=final-validation-before \
//   OPPORTUNITYLENS_LLM_BRIDGE=/path/bridge node experiments/run-final.js before
import { readFile, writeFile } from "node:fs/promises";
import { analyzeText } from "../src/analyzer.js";
import { traceIds, flushSentry, sentryEnabled } from "../src/tracing.js";
import { llmConfigured, LLM_MODEL } from "../src/llm.js";

const label = process.argv[2] || "before";
if (!llmConfigured()) { console.error("LLM not configured"); process.exit(2); }
const load = async (f) => JSON.parse(await readFile(new URL(f, import.meta.url), "utf8"));
const sets = [
  ["known-20", await load("./scenarios.json")],
  ["extra-10", await load("./scenarios-extra.json")],
  ["unseen-10", await load("./scenarios-unseen.json")],
];
const rows = [];
for (const [set, scenarios] of sets) {
  for (const s of scenarios) {
    const tracesBefore = traceIds.length;
    const t0 = performance.now();
    try {
      const r = await analyzeText(s.text);
      rows.push({ set, name: s.name, expect: s.expect, verdict: r.verdict,
        correct: r.verdict === s.expect, confidence: r.confidence,
        latencyMs: Math.round(performance.now() - t0),
        tokens: r.tokens, modelCalls: r.modelCalls, toolCalls: r.toolCalls,
        checks: r.checks, traceIds: traceIds.slice(tracesBefore), error: null });
    } catch (err) {
      rows.push({ set, name: s.name, expect: s.expect, verdict: null, correct: false,
        latencyMs: Math.round(performance.now() - t0), tokens: null, modelCalls: null,
        toolCalls: null, traceIds: traceIds.slice(tracesBefore),
        error: `${err.name}: ${err.message}`.slice(0, 300) });
    }
    const last = rows[rows.length - 1];
    console.log(`${set} | ${s.name} | expect ${s.expect} got ${last.verdict} ${last.correct ? "OK" : "MISS"} ${last.latencyMs}ms ${last.error || ""}`);
    await new Promise(r => setTimeout(r, 4500)); // stay under free-tier RPM
  }
}
const flushed = await flushSentry(20000);
const pct = (arr, p) => { const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p / 100 * a.length))]; };
const lat = rows.map(r => r.latencyMs);
const summary = {
  label, date: new Date().toISOString(), model: LLM_MODEL, sentryEnabled, flushed,
  environment: process.env.SENTRY_ENVIRONMENT || null,
  total: rows.length, correct: rows.filter(r => r.correct).length,
  accuracy: rows.filter(r => r.correct).length / rows.length,
  bySet: Object.fromEntries(sets.map(([set]) => { const r = rows.filter(x => x.set === set);
    return [set, { correct: r.filter(x => x.correct).length, total: r.length }]; })),
  latencyMs: { p50: pct(lat, 50), p95: pct(lat, 95), min: Math.min(...lat), max: Math.max(...lat) },
  tokens: { input: rows.reduce((a, r) => a + (r.tokens?.input || 0), 0),
            output: rows.reduce((a, r) => a + (r.tokens?.output || 0), 0) },
  modelCalls: rows.reduce((a, r) => a + (r.modelCalls || 0), 0),
  errors: rows.filter(r => r.error).length,
  errorRate: rows.filter(r => r.error).length / rows.length,
  misses: rows.filter(r => !r.correct).map(r => ({ set: r.set, name: r.name, expect: r.expect, got: r.verdict, error: r.error, traceIds: r.traceIds })),
  rows,
};
await writeFile(new URL(`./results-final-${label}.json`, import.meta.url), JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ ...summary, rows: undefined }, null, 2));
