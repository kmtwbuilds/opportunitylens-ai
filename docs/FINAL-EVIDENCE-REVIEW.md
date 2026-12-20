# Final evidence review — OpportunityLens AI (2026-12-20)

Status: frozen implementation unchanged; not published, not submitted, no
public repository created. This review only adds evidence documentation and
cropped copies of Yusuf's real Sentry screenshots under
`docs/screenshots/`.

## Screenshot verification (content checked, path not trusted)

| Source file | What it actually shows | Evidence use |
| --- | --- | --- |
| `26/262fd2...jpg` | Agent Activity, environment `blind-test-2026-12-20`, one Gemini chat, 1.60s, 484 in / 161 out. Matches raw blind row “Blind: leaderboard pool”, trace `7f9331744458490d919db3770b5d9104`. | Blind-test evidence |
| `5b/5b4fa5...jpg` | Trace `594e5ce7...`, environment `final-validation-after`, 1.70s, 483 in / 149 out. Matches the remaining ranking miss. | Remaining-failure evidence |
| `b1/b111f7...jpg` | Trace `12bafd5e...`, environment `final-validation-before`, root 1.26s, two spans. | Before / expired-listing evidence |
| `16/16c2a9...jpg` | Chat-span detail for the same before trace `12bafd5e...`, 271 in / 123 out, 1.26s. | Supporting detail, not a distinct scenario |
| `5e/5e45c3...jpg` | Agent Activity, trace `ffd876c6...`, environment `llm-real`, chat → `fetch_official_source` → chat. | Tool-execution evidence |
| `c4/c4b7eb...jpg` | Waterfall for the same `llm-real` trace, five spans including `gen_ai.execute_tool` and HTTP GET. | Strongest tool-call evidence |
| `ca/caa0db...jpg` | AI Agents Overview filtered to `final-validation-after`: 40 OpportunityLens runs, estimated cost $0.0207, Tool Calls empty, trace rows with 0 errors / 1 LLM call / 0 tool calls. | Aggregate after-run evidence (Figure 2) |
| `09/09fd19...jpg` | Optimized identical expired-listing trace `46cbb07b...`, environment `final-validation-after`, 1.14s, 478 in / 154 out. Original attribute panel contains egress geo; article crop excludes it. | Visual after half of before/after pair (Figure 4) |

Gap closed 2026-12-20: Yusuf supplied the AI Agents Overview and the
optimized identical-scenario screenshot. Both were verified from file
content and integrated as Figures 2 and 4. The article now has six figures:
tool execution, overview, before, after, blind, and remaining miss. Verdict
accuracy still comes from the raw labelled logs, not screenshots.

Cropped article copies remove phone/browser chrome and the long attribute
panels. That also removes egress geo fields, `server_name`, and other
operational attributes visible in the originals.

## Raw-log recomputation

Recomputed row by row from `experiments/results-final-before.json`,
`results-final-after.json`, and `results-blind-2026-12-20.json`:

| Run | Correct | Model calls | Tool calls | Errors | Provider tokens in/out | Latency p50/p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Before | 18/40 (45.0%) | 40 | 0 | 0 | 10,970 / 6,038 | 1,485 / 1,945 ms |
| After | 39/40 (97.5%) | 40 | 0 | 0 | 19,250 / 5,962 | 1,431 / 2,067 ms |
| Blind | 10/10 (100%) | 10 | 0 | 0 | 4,862 / 1,484 | 1,540 / 2,335 ms |

Before/after row name and expected-verdict order match the identical
40-scenario dataset exactly; each run has 40 unique trace IDs. Dataset
SHA-256 over name/expect/text tuples:
`7c1b31c4a20abe2e97bf57d44b5f38bfeb5262267675b83b4a5021d8949b1cdc`.

Leakage caveat remains: fixes were derived from before-run misses across
all 40, so 39/40 is tuning-set regression. The blind 10/10 was run after
freezing the prompt and is the held-out evidence.

## Identical scenario: wrong → fixed

Input: “Deadline December 18, 2026. Prize $500 worldwide. AI allowed.
PayPal payout.” Run date: 2026-12-20. Expected: **NO-GO**.

- Before: actual **GO**, confidence 95, Deadline Validity `pass`, trace
  `12bafd5e55974af39ca6e732667877cc`, 271/123 provider tokens, 1,259 ms.
- After: actual **NO-GO**, confidence 100, Deadline `fail` with evidence
  “Deadline December 18, 2026 is in the past (today is Dec 20, 2026)”,
  trace `46cbb07b9b224b07a57c3d34d32eeb26`, 478/154 provider tokens,
  1,142 ms.

Root cause: the model was not given the current date. Fix: inject the
actual date into the system prompt at call time.

## Remaining failure

Input: “Top 3 winners receive $1000. Deadline March 1, 2027. Worldwide.
AI allowed. Bank transfer.” Expected **HOLD**, actual **GO**, confidence
100, trace `594e5ce799b044b5b82308b8f167f040`.

Detection worked: Competition Type was `warn` with ranking evidence.
Verdict aggregation failed: the final verdict ignored its own warning.
There is no deterministic guard downgrading GO when a warn check exists.
It was not overfitted away after the miss was seen. A later blind
leaderboard scenario correctly returned HOLD, so the failure is
intermittent.

## Why Tool Calls = 0 in final validation

Final-validation and blind scenarios are text fixtures evaluated through
`analyzeText()`, which deliberately calls `runAgent(..., {allowTools:
false})`. There is no URL to fetch, so offering `fetch_official_source`
would add noise and possible irrelevant calls. This is by design, not a
broken tool integration.

The product URL path uses `analyze()` with tools enabled. Trace
`ffd876c65fb64260b8c91b66e83596c3` (`llm-real`) proves the full loop:
Gemini chat 1.30s → `execute_tool fetch_official_source` 855.20ms
(HTTP GET 821.82ms) → Gemini chat 1.57s, five spans, root 3.74s.

Judging risk: the official challenge requires model calls, tool calls,
and token usage. The article must foreground the `llm-real` tool trace,
not only the text-scenario validation traces.

## Technical success ≠ verdict accuracy

Both before and after runs had 0 technical errors, successful Sentry
flush, and successful model responses. Before still scored only 18/40.
Sentry proved the system ran and exposed latency, tokens, model, and span
structure; it did not by itself prove semantic correctness. Accuracy came
from joining trace IDs to labelled expected verdicts in the raw experiment
logs. That distinction is explicit in the final article draft.

## Accuracy / latency / token tradeoff

- Accuracy: 45.0% → 97.5% (+52.5 percentage points) on the tuning set;
  blind held-out result 10/10.
- Input tokens: 10,970 → 19,250 (+75.5%) because the explicit verdict
  policy and date context lengthened every prompt.
- Output tokens: 6,038 → 5,962 (−1.3%), essentially flat.
- Total tokens per scenario: 425.2 → 630.3 (+48.2%).
- Latency p50 improved slightly: 1,485 → 1,431 ms (−3.6%).
- Latency p95 worsened: 1,945 → 2,067 ms (+6.3%). Blind p95 was
  2,335 ms on only 10 scenarios, so tail estimates are noisy.
- Actual Gemini cost was $0 on the free tier. Sentry shows estimated
  per-trace cost below $0.01; that is not an invoice and no aggregate
  dollar cost is claimed.

Interpretation: the fix bought much higher verdict accuracy mainly with
input-token spend, not with materially worse median latency. The next
optimization target is prompt compression or caching the static policy,
while watching p95.

## Privacy / sensitive-data audit

- Cropped screenshots (including overview and optimized trace): no DSN, API
  key, email, password, Client Keys page, phone/browser chrome, or egress
  geo panel,
  or personal message content. Trace IDs and project/environment names are
  intentional competition evidence. Originals contain egress geo and
  `server_name` attributes; cropped article copies exclude those panels.
  A single-letter account avatar remains visible in two crops.
- Repository tracked files: secret-pattern scan found no DSN, Gemini key,
  password, or hard-coded credential. `.env` and `node_modules/` are
  gitignored. DSN/API key are read from environment/credential bridge.
- Traces use `sendDefaultPii: false` and an attribute scrubber. Raw logs
  contain synthetic scenario text, verdicts, checks, token counts,
  latency, and trace IDs; no personal data was found.
- Do not publish the uncropped originals; publish only
  `docs/screenshots/` crops.

## Official-rubric evaluation

Official criteria: meaningful use of Sentry Agent Tracing; how clearly
traces are explained; originality and creativity. Mandatory: model calls,
tool calls, token usage, traces/screenshots, demo video or working link,
English post with `#sentrychallenge`.

- Meaningful tracing: **strong**, provided the tool-execution trace is
  prominent. Real Gemini calls, real fetch tool, provider tokens,
  before/after/blind environments, two trace-led fixes, measured token
  tradeoff, and an honestly retained miss.
- Clarity: **strong**. Six real screenshots now cover tool execution,
  aggregate overview, identical-scenario before/after, blind test, and the
  remaining miss, each captioned with environment and trace ID where
  applicable.
- Originality: **moderate-strong**. Indonesia-specific opportunity
  GO/HOLD/NO-GO agent, honest rule-engine audit detour, leakage caveat,
  and blind test. Weakness: small synthetic datasets and a single model.
- Mandatory completeness: demo exists locally; publication-ready article
  draft exists with all screenshot evidence integrated. Publish still needs
  DEV username/approval, public repo approval, and demo upload/link; those
  are the only placeholders left in the article.

Final article draft: `docs/DEV-ARTICLE-FINAL-DRAFT.md`.
