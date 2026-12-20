---
title: OpportunityLens AI: Tracing an Agent That Says NO-GO
published: false
tags: devchallenge, sentrychallenge
---
*This is a submission for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02)*

## What I Built
OpportunityLens AI evaluates job, competition, grant and freelance
opportunities from their official URL. It fetches the source, then checks
deadline, geographic eligibility, reward, payout route, hidden costs
(deposits, KYC gates, credits-as-reward, minimum withdrawals), competition
type and AI policy, and returns a GO / HOLD / NO-GO verdict with a confidence
score and evidence for every check. The reasoning model is a deterministic
local rule engine, honestly labelled in its spans; the agent harness around
it (fetch tool, retries, caching, verdict) is what Sentry traces.

## Demo
[TODO after approval: demo video link + working link]

## Code
[TODO after approval: public repo link]

## How I Traced My Agent with Sentry
Manual `gen_ai` spans with @sentry/node: `invoke_agent OpportunityLens`
wraps `execute_tool fetch_official_source` and `chat
opportunitylens-rules-v1`, carrying token usage, latency and error types.
`sendDefaultPii: false` plus an attribute scrubber keep credentials and
personal data out of telemetry.
Live traces were sent on 2026-12-20 to the opportunitylens-ai project across baseline, fixed, extra and extra-fixed environments; trace IDs are recorded in experiments/results-*-traced.json. [TODO: attach real dashboard screenshots taken from the Sentry UI]

## What the Traces Showed
1. Performance: one fetch + one model span per analysis; duplicate URLs hit
   an in-memory cache (1 fetch, 1 cache hit in the experiment), so no
   repeated token spend on identical sources. Inference cost is $0 (local
   model); token counts are chars/4 estimates, labelled as estimates.
2. What went wrong: in a 20-scenario evaluation the agent scored 16/20.
   "No AI allowed" was read as AI-allowed, credits-as-reward passed as cash,
   and unknown deadline/payout still produced GO.
3. How I fixed it: banned-AI check first, credits flagged as hidden cost,
   critical unknowns force HOLD. After: 20/20, unit tests 3/3.
4. A second live batch of 10 new scenarios scored 8/10: "registration
   paused" and "US residents only" still returned GO. Both are now flagged,
   and the extra-fixed environment run scores 10/10.

## Traces and Screenshots
[TODO: Sentry screenshots — required, must be real]

## Bonus
Broken tool calls: bounded retries (max 2, backoff) surface as error spans
with error.type instead of silent loops. Wasted tokens: the source cache
eliminates duplicate fetches of the same official page.
