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
score and evidence for every check. Reasoning is a real Gemini model
(free tier): the model decides to call the fetch tool, reads the official
source, and returns the verdict.

## Demo
[TODO after approval: demo video link + working link]

## Code
[TODO after approval: public repo link]

## How I Traced My Agent with Sentry
Manual `gen_ai` spans with @sentry/node: `invoke_agent OpportunityLens`
wraps real `chat gemini-flash-lite-latest` provider calls and
`execute_tool fetch_official_source`, carrying provider-reported token
usage, latency and error types. An earlier build traced a local rule
engine as if it were a model; I audited it, replaced it with real LLM
calls, and documented the audit in docs/AUDIT-LLM.md.
`sendDefaultPii: false` plus an attribute scrubber keep credentials and
personal data out of telemetry.
Live real-LLM traces were sent on 2026-12-20 (environment=llm-real); trace IDs are recorded in experiments/results-llm.json. Example: ffd876c65fb64260b8c91b66e83596c3 (chat 1304ms, tool fetch 856ms, chat 1571ms, 2467/251 provider tokens). [TODO: attach real dashboard screenshots taken from the Sentry UI]

## What the Traces Showed
1. Performance: one fetch + one model span per analysis; duplicate URLs hit
   an in-memory cache (1 fetch, 1 cache hit in the experiment), so no
   repeated token spend on identical sources. Token counts come from the
   Gemini provider response on the free tier.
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
