---
title: "18/40 to 39/40: Debugging an AI Opportunity Agent with Sentry Traces"
published: false
tags: devchallenge, sentrychallenge
cover_image: https://raw.githubusercontent.com/kmtwbuilds/opportunitylens-ai/master/docs/cover.png
---

*This is a submission for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02).*

The dashboard was green. The agent was wrong. Sentry traces alone showed
healthy runs; the verdict errors only became visible when I combined those
traces with labelled experiment logs that recorded the expected verdict for
each scenario. That combination—trace evidence plus labelled outcomes—turned
an 18/40 agent into a 39/40 one, with the last failure still visible.

## What I Built

OpportunityLens AI evaluates job, competition, grant, and freelance
opportunities for an Indonesia-based builder. Give it an official URL and
a real Gemini model (`gemini-flash-lite-latest`, free tier) decides to
call a `fetch_official_source` tool, reads the official page, and returns
a **GO / HOLD / NO-GO** verdict with a confidence score and evidence for
every check:

- deadline validity;
- geographic eligibility;
- reward amount and payout route;
- hidden costs such as deposits, KYC gates, credits-as-reward, minimum
  withdrawals, entry fees, and paused registration;
- competition type, especially ranking-only prizes;
- AI policy.

I built it because opportunity listings are easy to misread. A large prize
means little if Indonesia is excluded, registration is paused, the reward
is platform credit, or the deadline passed two days ago. OpportunityLens
turns that preflight into an evidence-backed decision instead of a vibe.

## Demo

{% embed https://youtu.be/uKyQQHRU0g8 %}

59-second cinematic technical demo: the real app, real Sentry waterfall
and tool execution, the 18/40 → 39/40 tuning-set result, the 10/10 blind
test (n=10), and the one remaining failure. If the embed does not load,
watch it directly: https://youtu.be/uKyQQHRU0g8

Source code: https://github.com/kmtwbuilds/opportunitylens-ai (MIT License).
Judge setup: `npm install`, set `GEMINI_API_KEY` (free tier) and `SENTRY_DSN`,
run `npm start`, then open `http://localhost:4173`. No login is required.

## How I Traced My Agent with Sentry

I used manual `gen_ai` spans with `@sentry/node` rather than relying on
auto-instrumentation magic:

- `gen_ai.invoke_agent` wraps one complete OpportunityLens evaluation;
- `gen_ai.chat` wraps each real Gemini provider call;
- `gen_ai.execute_tool` wraps the real `fetch_official_source` execution;
- provider-reported input/output token usage, latency, model name, and
  `error.type` are recorded on the spans.

`sendDefaultPii: false` and an attribute scrubber keep credentials and
personal data out of telemetry. The Sentry DSN and Gemini API key only
come from the environment or a credential bridge; neither is committed.

### The honest detour

My first version was not good enough. It traced a local deterministic rule
engine as if it were a model: roughly 4.67 ms of “inference”, estimated
tokens, and only two spans. I audited that implementation, documented it,
and rebuilt the agent loop around real Gemini calls. That detour mattered:
Sentry made the fake-looking trace obvious, and the replacement trace now
shows real network inference and tool execution.

![Sentry waterfall for a real URL evaluation: Gemini chat, execute_tool fetch_official_source with an HTTP GET child span, then a second Gemini chat. Root duration 3.74 seconds, five spans, environment llm-real.](https://raw.githubusercontent.com/kmtwbuilds/opportunitylens-ai/master/docs/screenshots/llm-real-waterfall.jpg)

*Figure 1 — The complete URL-agent loop. Trace
`ffd876c65fb64260b8c91b66e83596c3`, environment `llm-real`: Gemini chat
1.30s → `execute_tool fetch_official_source` 855.20ms (HTTP GET
821.82ms) → Gemini chat 1.57s. This is the tool-execution evidence; the
text-scenario validation below intentionally disables tools.*

## What the Traces Showed

### How the agent performs

I evaluated the agent on 40 labelled scenarios: 20 known cases, 10 extra
cases, and 10 initially unseen cases. Every scenario was a real Gemini
call traced to Sentry. I then froze the prompt and ran 10 brand-new blind
scenarios once, without changing the prompt after seeing the results.

| Run | Correct verdicts | Model calls | Tool calls | Errors | Provider tokens in/out | Latency p50/p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Before | 18/40 (45.0%) | 40 | 0 | 0 | 10,970 / 6,038 | 1,485 / 1,945 ms |
| After | 39/40 (97.5%) | 40 | 0 | 0 | 19,250 / 5,962 | 1,431 / 2,067 ms |
| Blind | 10/10 (100%) | 10 | 0 | 0 | 4,862 / 1,484 | 1,540 / 2,335 ms |

Token counts come from the provider response, never from an estimator.
Actual Gemini cost was $0 on the free tier. Sentry displays an estimated
cost below $0.01 per trace and $0.0207 across the 40 after-run traces; I
treat those figures as estimates, not an invoice.

Why are Tool Calls zero in the validation runs? Those scenarios are text
fixtures, evaluated through `analyzeText()` with tools deliberately
disabled. There is no URL to fetch, so offering a fetch tool would only
add noise. The product URL path enables tools, as Figure 1 shows. Keeping
the two paths separate made the labelled evaluation cheaper and easier to
interpret, while the URL trace proves the full agent loop.

![Sentry AI Agents Overview for the after run: 40 OpportunityLens agent runs, estimated cost $0.0207, Tool Calls panel empty, and trace rows showing zero errors, one LLM call, zero tool calls, and roughly 590-650 total tokens each.](https://raw.githubusercontent.com/kmtwbuilds/opportunitylens-ai/master/docs/screenshots/ai-agents-overview-after.jpg)

*Figure 2 — AI Agents Overview, environment `final-validation-after`: 40
agent runs and an empty Tool Calls panel. The zero is intentional for the
text fixtures; Figure 1 proves tool execution on the URL path. Verdict
accuracy in the table comes from the raw labelled logs, not from this
overview.*

### Technical success is not verdict accuracy

Both the before and after validation runs had zero technical errors and
successful Sentry flushes. The before run still scored only 18/40.

That distinction became the central lesson of the project. Sentry proved
that the agent ran, which model answered, how long it took, and how many
tokens it consumed. It did not prove that the verdict was semantically
correct. Accuracy only appeared when I joined each trace ID to a labelled
expected verdict in the raw experiment log. Healthy traces can still
contain bad decisions.

### What went wrong

The first 40-scenario run exposed three real problems.

**1. The model did not know today's date.**

One identical scenario made the bug unmistakable:

> Deadline December 18, 2026. Prize $500 worldwide. AI allowed. PayPal
> payout.

The run date was December 20, 2026, so the expected verdict was
**NO-GO**. The agent returned **GO** with 95 confidence and marked
Deadline Validity as `pass`.

![Sentry Agent Activity for the before trace in final-validation-before: one Gemini chat span, root duration 1.26 seconds, two spans.](https://raw.githubusercontent.com/kmtwbuilds/opportunitylens-ai/master/docs/screenshots/before-expired-trace.jpg)

*Figure 3 — Before: the expired-listing scenario was technically
successful but semantically wrong. Expected NO-GO, actual GO. Trace
`12bafd5e55974af39ca6e732667877cc`, environment
`final-validation-before`, 271 input / 123 output provider tokens.*

**2. The verdict policy was ambiguous.**

Warnings such as a deposit bond, KYC gate, credits-as-reward, trial
subscription, entry fee, or paused registration often collapsed into
NO-GO. At the same time, clean listings that said “worldwide” and named a
payout rail sometimes received HOLD. The model was detecting many of the
right facts but aggregating them inconsistently.

**3. Ranking competitions could slip through as GO.**

A top-3-only prize should be HOLD for my use case: it is a ranking
competition, not direct paid work. The policy needed to say that
explicitly—and, as the remaining miss below shows, even an explicit rule
does not guarantee consistent aggregation.

### How I fixed it

I made two changes:

1. **Inject the current date into the system prompt at call time.** The
   model no longer has to guess whether a deadline is in the past.
2. **State the verdict policy explicitly.** NO-GO is reserved for hard
   fails such as an expired deadline, Indonesia exclusion, an AI ban, or
   pay-to-unlock fees. HOLD covers warnings and unknowns. GO criteria are
   spelled out, including that “worldwide” evidences eligibility and a
   named payout currency evidences only the currency a listing states.

One limitation matters here: payout currency alone does not establish a
payment method or payout accessibility. A listing that says “$500” or
“500 USDC” has not thereby proved how payment is made, whether that method
is accessible from Indonesia, whether withdrawal will succeed, or whether
fees, minimums, identity checks, or account restrictions will block
payment. OpportunityLens therefore treats currency as one piece of
evidence, not as proof of a usable payout route; a production decision
still needs the organizer's payout terms checked directly.

The same expired-listing scenario then returned **NO-GO** with 100
confidence. Its Deadline check became `fail`, with evidence: “Deadline
December 18, 2026 is in the past (today is Dec 20, 2026).” The after
trace is `46cbb07b9b224b07a57c3d34d32eeb26`, environment
`final-validation-after`, 478 input / 154 output provider tokens,
1,142 ms.

![Sentry Agent Activity for the optimized identical expired-listing scenario: one Gemini chat span, 1.14 seconds, 478 input and 154 output tokens, environment final-validation-after.](https://raw.githubusercontent.com/kmtwbuilds/opportunitylens-ai/master/docs/screenshots/after-expired-trace.jpg)

*Figure 4 — After: the identical expired-listing scenario. Expected
NO-GO, actual NO-GO. Trace `46cbb07b9b224b07a57c3d34d32eeb26`,
environment `final-validation-after`, 478 input / 154 output provider
tokens. Together with Figure 3, this is the visual before/after pair; the
verdicts themselves come from the raw experiment logs.*

Across the identical 40 scenarios, accuracy rose from **18/40 to
39/40**: known 19/20, extra 10/10, unseen 10/10.

I need to be precise about that number. The fixes were derived from the
before-run misses across all 40 scenarios, so 39/40 is a regression result
on a tuning set, not a held-out generalization estimate. The held-out
check was the blind run after freezing the prompt: **10/10**, with no
prompt changes afterward.

![Sentry Agent Activity for a blind-test trace: one Gemini chat, 1.60 seconds, 484 input and 161 output tokens, environment blind-test-2026-12-20.](https://raw.githubusercontent.com/kmtwbuilds/opportunitylens-ai/master/docs/screenshots/blind-test-agent-activity.jpg)

*Figure 5 — Blind held-out evidence. “Blind: leaderboard pool” expected
HOLD and returned HOLD. Trace `7f9331744458490d919db3770b5d9104`,
environment `blind-test-2026-12-20`, 484 input / 161 output provider
tokens.*

### The one failure I kept

One miss remains, documented rather than overfitted away:

> Top 3 winners receive $1000. Deadline March 1, 2027. Worldwide. AI
> allowed. Bank transfer.

Expected **HOLD**, actual **GO**, confidence 100.

![Sentry Agent Activity for the remaining ranking-competition miss in final-validation-after: one Gemini chat, 1.70 seconds, 483 input and 149 output tokens.](https://raw.githubusercontent.com/kmtwbuilds/opportunitylens-ai/master/docs/screenshots/remaining-ranking-miss.jpg)

*Figure 6 — The remaining failure. Trace
`594e5ce799b044b5b82308b8f167f040`, environment
`final-validation-after`. The raw log shows the model's Competition Type
check was `warn`, but the final verdict ignored that warning.*

Detection worked; verdict aggregation failed. There is no deterministic
post-policy guard yet that downgrades GO when a `warn` check exists. A
later blind leaderboard scenario correctly returned HOLD, so the failure
is intermittent. The next engineering fix is to derive or validate the
final verdict from checks in code, or retry verdicts that contradict
warn/fail checks. I did not apply that fix after seeing this miss because
I wanted the blind result and the reported failure to stay honest.

### The tradeoff: accuracy bought with input tokens

The fix was not free, and Sentry made the cost visible:

- accuracy rose by 52.5 percentage points on the tuning set;
- input tokens rose 75.5%, from 10,970 to 19,250, because the explicit
  policy prompt is longer;
- output tokens were essentially flat, 6,038 → 5,962;
- total tokens per scenario rose from 425.2 to 630.3;
- median latency improved slightly, 1,485 → 1,431 ms;
- p95 latency worsened, 1,945 → 2,067 ms.

In other words, I bought verdict accuracy mainly with input-token spend,
not with materially worse median latency. Prompt compression is the next
optimization target, while watching the p95 tail; any caching of the
static policy would need its own before/after token measurement before I
could claim a saving. The blind run's p95 was 2,335 ms, but with only 10
scenarios that tail estimate is noisy.

## Traces and Screenshots

The screenshots in this post are cropped copies of real Sentry dashboard
views. Cropping removes phone/browser chrome and long attribute panels,
including operational fields that do not help judges. No screenshot was
fabricated.

Evidence index:

- Tool execution: trace `ffd876c65fb64260b8c91b66e83596c3`,
  environment `llm-real` — Figure 1.
- AI Agents Overview, 40 after-run traces, Tool Calls intentionally zero:
  environment `final-validation-after` — Figure 2.
- Before, expired listing wrongly GO: trace
  `12bafd5e55974af39ca6e732667877cc`, environment
  `final-validation-before` — Figure 3.
- After, identical expired listing correctly NO-GO: trace
  `46cbb07b9b224b07a57c3d34d32eeb26`, environment
  `final-validation-after` — Figure 4.
- Blind leaderboard correctly HOLD: trace
  `7f9331744458490d919db3770b5d9104`, environment
  `blind-test-2026-12-20` — Figure 5.
- Remaining ranking miss: trace
  `594e5ce799b044b5b82308b8f167f040`, environment
  `final-validation-after` — Figure 6.

## Bonus

### Wasted tokens

The clearest wasted-token finding was the cost of my own fix: input
tokens rose 75.5% after adding the explicit policy. That was worth it for
accuracy, but it is now the main optimization target.

Duplicate official URLs also hit an in-memory source cache: in the cache
experiment, the same source produced one fetch and one cache hit, so the
page was not re-fetched. I did not measure any token saving from that
cache, so I do not claim one.

### Broken tool calls

Fetch retries are bounded, with backoff, and failures surface as error
spans with `error.type` instead of silent loops. The agent loop itself is
capped at four steps. In the final validation and blind runs there were
zero technical errors; the important failures were semantic verdict
errors, which is exactly why labelled evaluation had to sit beside the
traces.

## What I Learned

Sentry Agent Tracing did not magically make the agent correct. It made the
agent inspectable.

The traces showed real model latency, provider token usage, tool
execution, and the cost of a longer policy prompt. Joining those traces to
labelled outcomes exposed a missing date, an ambiguous verdict policy, and
one stubborn aggregation failure. The result improved from 18/40 to
39/40 on the tuning set and held up at 10/10 on a blind set, while the
remaining miss stayed visible instead of being hidden behind a perfect
score.

That is the debugging story I wanted from this challenge: not “the agent
works because the dashboard is green,” but “here is the trace, here is the
wrong verdict, here is the fix, here is what it cost, and here is the
failure that remains.”
