import { readFile, writeFile } from "node:fs/promises";
import { reason, fetchSource, stats } from "../src/analyzer.js";
import { invokeAgent, toolSpan, modelSpan, traceLog } from "../src/tracing.js";

const scenarios = JSON.parse(await readFile(new URL("./scenarios.json", import.meta.url)));
const now = new Date("2026-12-20T00:00:00Z");
let pass = 0; const rows = [];
for (const s of scenarios) {
  traceLog.length = 0;
  const { result, inputTokens, outputTokens } = await invokeAgent(async () =>
    modelSpan("opportunitylens-rules-v1", s.text, async () => reason(s.text, now)));
  const ok = result.verdict === s.expect; if (ok) pass++;
  rows.push({ name: s.name, expect: s.expect, got: result.verdict, confidence: result.confidence, inputTokens, outputTokens, ok });
}
// Duplicate-fetch check: same URL twice should hit cache the second time.
const url = "https://dev.to/challenges/sentry-2026-12-02";
await toolSpan("fetch_official_source", () => fetchSource(url));
await toolSpan("fetch_official_source", () => fetchSource(url));
const summary = { date: new Date().toISOString(), scenarios: scenarios.length, passed: pass,
  accuracy: pass / scenarios.length, fetchStats: stats, rows };
await writeFile(new URL("./results.json", import.meta.url), JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ scenarios: summary.scenarios, passed: pass, fetchStats: stats }, null, 2));
