# Competition readiness review (2026-12-20)

## Remaining failure and root cause
Scenario: "Ranking competition" — "Top 3 winners receive $1000. Deadline
March 1, 2027. Worldwide. AI allowed. Bank transfer." Expected HOLD, got GO,
confidence 100, trace `594e5ce799b044b5b82308b8f167f040`
(environment `final-validation-after`).

The model actually detected the warning: its Competition Type check is
`warn` with evidence "Top 3 winners receive $1000 (ranking/leaderboard)".
The failure is verdict aggregation, not detection: the LLM returned GO
despite its own warn check and the explicit HOLD-for-ranking policy. There
is no deterministic post-policy guard in code that downgrades GO when a
warn/unknown check exists, so a single inconsistent model decision passes
through. Confidence 100 shows the model did not flag its own inconsistency.
Fix candidate (not applied, to avoid overfitting after seeing the miss):
derive the final verdict from checks in code, or reject/retry verdicts that
contradict warn/fail checks. The later blind leaderboard scenario passed
(trace `7f9331744458490d919db3770b5d9104`), so this is intermittent.

## Dataset identity and leakage audit
Before and after used the identical 40 scenarios (20 known + 10 extra +
10 unseen): row name/expect order matches the scenario files exactly in
both result files; dataset SHA-256 over name/expect/text tuples:
`7c1b31c4a20abe2e97bf57d44b5f38bfeb5262267675b83b4a5021d8949b1cdc`.
40 rows and 40 unique trace IDs in each run.

Leakage caveat, stated honestly: the prompt fixes (date injection, explicit
verdict policy) were derived from the before-run misses across all 40
scenarios, including the 10 "unseen" ones. So 39/40 is a regression result
on a tuning set, not a held-out generalization estimate. The genuinely
held-out evidence is the blind test below, run after the prompt was frozen.

## Blind test (10 new scenarios, prompt frozen)
Run 2026-12-20, environment `blind-test-2026-12-20`, real Gemini,
Sentry flush ok. Prompt source (`src/analyzer.js`) SHA-256
`7cb877a3355243776ae94e9a67fa1288c0f2d17ceccbf27735874569cd618fce`;
scenario file SHA-256
`89603be75aa8df7ea7505e1c7397e3ef7eb44c64a52a2d6abf9f4b15d1c73cba`.
Prompt was not changed after seeing results.
Result: 10/10, latency p50 1540ms / p95 2335ms, provider tokens
4862 in / 1484 out, 0 errors. Evidence:
`experiments/results-blind-2026-12-20.json` (10 rows, 10 trace IDs).

## Verified numbers
Recomputed from row-level JSON, matches summaries exactly:
- Before: 18/40, p50 1485ms, p95 1945ms, tokens 10970/6038, 0 errors.
- After: 39/40, p50 1431ms, p95 2067ms, tokens 19250/5962, 0 errors.
- Blind: 10/10, p50 1540ms, p95 2335ms, tokens 4862/1484, 0 errors.
Percentile method: sorted latencies, index floor(p/100 * n), as coded in
the runners. Token counts are provider-reported (`estimated: false`).

## Screenshots still needed (from Yusuf's Sentry account)
1. AI Agents overview filtered to environment `final-validation-after`
   (model calls, token usage, latency visible).
2. Trace waterfall `12bafd5e55974af39ca6e732667877cc`
   (environment `final-validation-before`, expired listing wrongly GO —
   the date bug).
3. Trace waterfall `594e5ce799b044b5b82308b8f167f040`
   (environment `final-validation-after`, remaining ranking miss).
4. Trace waterfall in environment `blind-test-2026-12-20`, e.g.
   `7f9331744458490d919db3770b5d9104` (blind leaderboard, HOLD correct).
5. A URL-analyze trace with tool execution: environment
   `final-validation-demo` (chat → execute_tool fetch_official_source →
   chat, 2881/249 tokens) or `llm-real` trace
   `ffd876c65fb64260b8c91b66e83596c3`.
Do not screenshot Client Keys/DSN pages.

## Rubric self-evaluation (official criteria)
- Meaningful use of Sentry Agent Tracing: strong. Real Gemini model
  calls, real tool execution, provider token usage, before/after/blind
  environments, two bugs found and fixed from traces, wasted-token
  tradeoff measured. Weakness: text scenarios have no tool span (by
  design, allowTools=false); tool evidence rests on URL runs.
- How clearly traces are explained: strong if screenshots land; article
  already narrates performance, failures, fixes with trace IDs. Weakness:
  screenshots are the mandatory proof and are still missing.
- Originality and creativity: moderate-strong. Opportunity GO/HOLD/NO-GO
  agent for an Indonesia-based builder is a real personal use case, plus
  the honest rule-engine audit detour. Weakness: single-model, small
  synthetic scenario sets; 39/40 must be framed as tuning-set regression
  with blind 10/10 as held-out evidence, which the article now does.
Mandatory items: traces+screenshots (screenshots pending), demo video
(ready, docs/demo.mp4 25.5s), English post with #sentrychallenge (draft
ready), one entry, 18+. Blockers: screenshots, DEV username, publish and
public-repo approval, demo upload link.
