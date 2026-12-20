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
