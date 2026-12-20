---
title: "18/40 to 39/40: Debugging an AI Opportunity Agent with Sentry Traces"
published: false
tags: devchallenge, sentrychallenge
---
> SUPERSEDED — do not publish this draft. The publication-ready version is
> `DEV-ARTICLE-FINAL-DRAFT.md` in this folder.

*This is a submission for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02)*

## What I Built
OpportunityLens AI evaluates job, competition, grant and freelance
opportunities from their official URL. A real Gemini model
(gemini-flash-lite-latest, free tier) decides to call a
`fetch_official_source` tool, reads the official page, and returns a
GO / HOLD / NO-GO verdict with a confidence score and evidence for every
check: deadline validity, geographic eligibility for an Indonesia-based
builder, reward, payout route, hidden costs (deposits, KYC gates,
credits-as-reward, minimum withdrawals, paused registration), competition
type and AI policy.

## Demo
[TODO after approval: demo video link — recorded from the real app,
25 seconds, dashboard run included]
[TODO after approval: working link or judge testing instructions —
`npm install`, set `GEMINI_API_KEY` (free tier) and `SENTRY_DSN`,
`npm start`, open http://localhost:4173]

## Code
[TODO after approval: public repo link]

## How I Traced My Agent with Sentry
Manual `gen_ai` spans with @sentry/node, no auto-instrumentation magic:
`invoke_agent OpportunityLens` wraps real `chat gemini-flash-lite-latest`
provider calls and `execute_tool fetch_official_source`, carrying
provider-reported token usage (`gen_ai.usage.input_tokens` /
`output_tokens`), latency and `error.type`. `sendDefaultPii: false` plus
an attribute scrubber keep credentials and personal data out of telemetry;
the DSN and API key only ever come from the environment.

Honest detour: my first build traced a local rule engine as if it were a
model — 4.67ms "inference", estimated tokens, two spans. I audited it,
documented it in `docs/AUDIT-LLM.md`, and rebuilt the loop on real Gemini
calls. A live trace now shows chat 1028ms → execute_tool fetch 628ms →
chat 1693ms, 2881/249 provider tokens, 2 model calls + 1 tool call.

## What the Traces Showed
### How the agent performs
Final validation: 40 scenarios (20 known + 10 extra + 10 unseen), every
one a real Gemini call traced to Sentry, 0 errors. After fixes: latency
p50 1431ms, p95 2067ms; provider tokens 19250 in / 5962 out for the whole
batch. Cost on the free tier: $0, with token counts taken from the
provider response, never estimated.

### What went wrong
The first 40-scenario run scored only 18/40. The traces and misses showed
three real problems:
1. **The model did not know today's date.** An expired 2026-12-18 listing
   got GO (trace `12bafd5e55974af39ca6e732667877cc`); an
   expired-yesterday ISO deadline also got GO
   (trace `c8bb28caa065479f95c534c43bb9c75b`).
2. **The verdict policy was ambiguous.** Warnings — deposit bond, KYC
   gate, credits-as-reward, trial subscription, paused registration —
   collapsed into NO-GO, while clean listings stating "worldwide" plus a
   named payout rail still got HOLD.
3. **Ranking competitions slipped through** as GO
   (trace `6cad8d18d3c44e6ab175c4c6a37658d6`).

### How I fixed it
Inject the current date into the system prompt at call time, and state the
verdict policy explicitly: NO-GO only for hard fails (expired, Indonesia
excluded, AI banned, pay-to-unlock fees); HOLD for warnings and unknowns;
GO criteria spelled out, including "worldwide evidences eligibility" and
"a named payout currency evidences only the stated currency" — currency
alone does not establish a payment method or payout accessibility.

After: **39/40** (known 19/20, extra 10/10, unseen 10/10), same 0 error
rate, p50 latency slightly better at 1431ms. The tradeoff is visible in
the traces too: input tokens rose ~75% (10970 → 19250) because the
explicit policy prompt is longer, while output tokens stayed flat
(6038 → 5962). That is the wasted-token cost of the fix, measured, not
guessed.

One miss remains, documented rather than overfitted away: the
ranking-competition scenario (top-3 winners) still returns GO despite the
explicit HOLD rule (trace `594e5ce799b044b5b82308b8f167f040`). The trace
shows why: the model's own Competition Type check is `warn`, but its final
verdict ignored that warning — a verdict-aggregation inconsistency, not a
detection failure, and there is no deterministic guard yet that downgrades
GO when a warn check exists.

Honesty about the 39/40: the fixes were derived from the before-run misses
across all 40 scenarios, so that number is a regression result on a tuning
set, not held-out generalization. The held-out check came after freezing
the prompt: 10 brand-new blind scenarios, run once, no prompt changes
afterward — 10/10, p50 1540ms, p95 2335ms, 4862/1484 provider tokens,
0 errors (environment `blind-test-2026-12-20`).

An earlier legacy experiment is kept separate in the repo: a deterministic
regex baseline (20 scenarios, 16/20 → 20/20, estimated tokens) that
exposed "No AI allowed" being read as AI-allowed and credits passing as
cash. It is labelled baseline-only everywhere it appears.

## Traces and Screenshots
[TODO screenshots from the Sentry UI, not fabricated: (1) AI Agents
overview, environment final-validation-after; (2) waterfall
12bafd5e55974af39ca6e732667877cc (before, expired listing wrongly GO);
(3) waterfall 594e5ce799b044b5b82308b8f167f040 (after, remaining ranking
miss); (4) waterfall 7f9331744458490d919db3770b5d9104 (blind leaderboard,
HOLD correct); (5) URL run with tool execution, environment
final-validation-demo or llm-real trace ffd876c65fb64260b8c91b66e83596c3.]

## Bonus
- **Wasted tokens:** duplicate URLs hit an in-memory source cache
  (1 fetch + 1 cache hit in the experiment), so the identical official page
  was not re-fetched. No token saving from the cache was measured, so none
  is claimed. The prompt-length tradeoff above is the other side of the
  same ledger.
- **Broken tool calls:** fetch retries are bounded (max 2, backoff) and
  surface as error spans with `error.type` instead of silent loops; the
  agent loop itself is capped at 4 steps.
