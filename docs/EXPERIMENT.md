# Phase 4 Experiment — before/after
20 scenarios (expired listings, excluded countries, deposit bonds, KYC gates,
credits-as-reward, minimum-withdrawal traps, AI bans, ranking competitions).
Full data: experiments/results-before.json, experiments/results-after.json.

Before: 16/20 correct verdicts. Failures found by inspecting per-scenario traces:
1. "No AI allowed" was read as AI-allowed (regex order bug) → false GO.
2. Reward paid in platform credits was not flagged as a hidden cost → false GO.
3. Unknown deadline or unknown payout rail still allowed GO.
Fixes: banned-AI check runs first; credits/gift-card/points flagged;
critical unknowns force HOLD.
After: 20/20. Unit tests 3/3.
Duplicate-fetch waste: same URL analyzed twice = 1 fetch + 1 cache hit
(fetchStats in results), so no repeated token spend on identical sources.
Retries: bounded at 2 with backoff, counted in stats and visible as error spans.

## Live Sentry run (2026-12-20)
Real telemetry sent to the opportunitylens-ai Sentry project (Node.js,
Error Monitoring + Tracing), DSN supplied via SENTRY_DSN env only.
- environment=baseline: 20 scenarios, 16/20, 420 input / 3219 output tokens (est.), flush ok, 20 trace IDs in experiments/results-baseline-traced.json
- environment=fixed: 20/20, 420 / 3226 tokens, 1 fetch + 1 cache hit, 21 traces in experiments/results-fixed-traced.json
- environment=extra: 10 new scenarios, first run 8/10 — "registration paused" and "US residents only" incorrectly returned GO.
- Fixes: paused/closed registration flagged as hidden cost; explicit residents-only restriction fails geographic eligibility.
- environment=extra-fixed: 10/10, 195 / 1604 tokens, traces in experiments/results-extra-traced.json
Unit tests 3/3 after fixes.

## Real-LLM run (2026-12-20, environment=llm-real)
After the honest audit in docs/AUDIT-LLM.md, the agent loop was rebuilt on
real Gemini calls. Official challenge URL: 2 model calls + 1 executed
fetch tool call, provider tokens 2467/251, verdict GO, trace
ffd876c65fb64260b8c91b66e83596c3. Three listing cases: NO-GO, NO-GO, GO.
Data: experiments/results-llm.json. Earlier baseline/fixed numbers above
were the legacy rule engine with estimated tokens, kept as baseline only.

## Final validation — real Gemini, 40 scenarios (2026-12-20)
Separate from the legacy regex experiment above. All numbers below are real
Gemini (gemini-flash-lite-latest, free tier) calls with provider-reported
tokens, traced to Sentry. Data: experiments/results-final-before.json and
experiments/results-final-after.json; runner: experiments/run-final.js.
Sets: 20 known + 10 extra + 10 unseen (scenarios-unseen.json).

Before (environment=final-validation-before): 18/40 correct (45%).
Known 7/20, extra 4/10, unseen 7/10. Latency p50 1485ms, p95 1945ms.
Tokens 10970 in / 6038 out. Errors 0/40. Flush ok.
What the traces/misses showed:
1. The model did not know today's date: an expired 2026-12-18 listing got GO
   (trace 12bafd5e55974af39ca6e732667877cc), expired-yesterday ISO got GO
   (c8bb28caa065479f95c534c43bb9c75b).
2. Verdict policy was ambiguous: warnings (deposit, KYC, credits, trial,
   entry fee, paused) collapsed to NO-GO, while clean listings with
   "worldwide" + named payout rail still got HOLD.
3. Ranking competition got GO (6cad8d18d3c44e6ab175c4c6a37658d6).
Fix: inject the current date into the system prompt at call time and state
the verdict policy explicitly (NO-GO hard fails only; HOLD for warnings/
unknowns; GO criteria including worldwide = eligibility evidenced).

After (environment=final-validation-after): 39/40 correct (97.5%).
Known 19/20, extra 10/10, unseen 10/10. Latency p50 1431ms, p95 2067ms,
min 1071ms, max 2192ms. Tokens 19250 in / 5962 out. Errors 0/40. Flush ok.
Tradeoff, stated honestly: input tokens rose ~75% (10970 -> 19250) because
the explicit policy prompt is longer; output tokens were flat. That is the
wasted-token cost of the fix, visible in the traces.
Remaining miss (not hidden): "Ranking competition" (top-3 winners) still
returns GO despite the explicit HOLD rule
(trace 594e5ce799b044b5b82308b8f167f040). No further prompt overfitting was
done to force a perfect score.
