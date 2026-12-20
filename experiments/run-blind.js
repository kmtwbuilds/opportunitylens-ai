import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { analyzeText } from "../src/analyzer.js";
import { traceIds, flushSentry, sentryEnabled } from "../src/tracing.js";
import { llmConfigured, LLM_MODEL } from "../src/llm.js";
if (!llmConfigured()) { console.error("LLM not configured"); process.exit(2); }
const scenarioRaw = await readFile(new URL("./scenarios-blind-2026-12-20.json", import.meta.url), "utf8");
const analyzerRaw = await readFile(new URL("../src/analyzer.js", import.meta.url), "utf8");
const sha = s => createHash("sha256").update(s).digest("hex");
const scenarios = JSON.parse(scenarioRaw);
const rows = [];
for (const s of scenarios) {
  const before = traceIds.length, t0 = performance.now();
  try {
    const r = await analyzeText(s.text);
    rows.push({name:s.name,expect:s.expect,verdict:r.verdict,correct:r.verdict===s.expect,confidence:r.confidence,latencyMs:Math.round(performance.now()-t0),tokens:r.tokens,modelCalls:r.modelCalls,toolCalls:r.toolCalls,checks:r.checks,traceIds:traceIds.slice(before),error:null});
  } catch(err) {
    rows.push({name:s.name,expect:s.expect,verdict:null,correct:false,latencyMs:Math.round(performance.now()-t0),tokens:null,traceIds:traceIds.slice(before),error:`${err.name}: ${err.message}`.slice(0,300)});
  }
  const last=rows.at(-1); console.log(`${s.name} | expect ${s.expect} got ${last.verdict} ${last.correct?"OK":"MISS"} ${last.latencyMs}ms`);
  await new Promise(r=>setTimeout(r,4500));
}
const flushed=await flushSentry(20000);
const lat=rows.map(r=>r.latencyMs).sort((a,b)=>a-b), pct=p=>lat[Math.min(lat.length-1,Math.floor(p/100*lat.length))];
const summary={label:"blind-2026-12-20",date:new Date().toISOString(),model:LLM_MODEL,sentryEnabled,flushed,environment:process.env.SENTRY_ENVIRONMENT||null,promptSourceSha256:sha(analyzerRaw),scenarioSha256:sha(scenarioRaw),promptChangedAfterResults:false,total:rows.length,correct:rows.filter(r=>r.correct).length,accuracy:rows.filter(r=>r.correct).length/rows.length,latencyMs:{p50:pct(50),p95:pct(95),min:Math.min(...lat),max:Math.max(...lat)},tokens:{input:rows.reduce((a,r)=>a+(r.tokens?.input||0),0),output:rows.reduce((a,r)=>a+(r.tokens?.output||0),0)},errors:rows.filter(r=>r.error).length,misses:rows.filter(r=>!r.correct),rows};
await writeFile(new URL("./results-blind-2026-12-20.json",import.meta.url),JSON.stringify(summary,null,2));
console.log(JSON.stringify({...summary,rows:undefined},null,2));
