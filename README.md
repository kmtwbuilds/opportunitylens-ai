# OpportunityLens AI

![OpportunityLens AI cover](docs/cover.png)

An AI agent that evaluates job, competition, grant, and freelance
opportunities from their official source URL: deadline validation,
geographic eligibility, reward and payout checks, hidden-cost detection,
competition assessment, and an evidence-based **GO / HOLD / NO-GO**
verdict with a confidence score.

Built for the Sentry Agent Tracing Challenge. A real Gemini model
(`gemini-flash-lite-latest`, free tier) decides to call a
`fetch_official_source` tool, reads the official page, and returns the
verdict. Every run is traced with **Sentry Agent Tracing** manual `gen_ai`
spans:

`gen_ai.invoke_agent` → `gen_ai.chat` → `gen_ai.execute_tool
fetch_official_source` → `gen_ai.chat`

Provider-reported token usage, latency, model name, and `error.type` are
recorded on the spans. No credentials or personal data are attached to
telemetry (`sendDefaultPii: false` plus an attribute scrubber).

![OpportunityLens dashboard](docs/dashboard.png)

## Results (real Gemini, labelled scenarios)

Verdict errors were found by combining Sentry traces with labelled
experiment logs: the traces showed healthy runs, and only the labelled
expected verdicts revealed which decisions were wrong.

| Run | Correct verdicts | Errors | Provider tokens in/out | Latency p50/p95 |
| --- | ---: | ---: | ---: | ---: |
| Before | 18/40 (45.0%) | 0 | 10,970 / 6,038 | 1,485 / 1,945 ms |
| After | 39/40 (97.5%) | 0 | 19,250 / 5,962 | 1,431 / 2,067 ms |
| Blind (frozen prompt) | 10/10 (100%) | 0 | 4,862 / 1,484 | 1,540 / 2,335 ms |

39/40 is a regression result on the tuning set the fixes were derived
from, not a held-out estimate; the blind run is the held-out check. One
ranking-competition miss remains documented in
`docs/DEV-ARTICLE-FINAL-DRAFT.md`.

Limitation: payout currency alone does not establish a payment method or
payout accessibility (for example from Indonesia). Currency is one piece
of evidence; organizer payout terms still need direct checking.

## Run

Requirements: Node.js 18+ (uses global `fetch` and `node --test`).

```bash
npm install
GEMINI_API_KEY=<free AI Studio key> SENTRY_DSN=<your free Sentry DSN> npm start
# open http://localhost:4173
```

| Environment variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes, for analysis | Gemini free-tier API key |
| `SENTRY_DSN` | No | Enables Sentry Agent Tracing; without it the app still runs |
| `SENTRY_ENVIRONMENT` | No | Sentry environment label (default `development`) |
| `GEMINI_MODEL` | No | Model override (default `gemini-flash-lite-latest`) |
| `PORT` | No | HTTP port (default `4173`) |

Never commit real keys. `.env` and `node_modules/` are gitignored.

## Test and experiments

```bash
npm test                 # unit tests (3/3)
npm run experiment       # legacy regex baseline, 20 scenarios, estimated tokens
```

Final validation (real Gemini, 40 labelled scenarios, traced):

```bash
GEMINI_API_KEY=<key> SENTRY_DSN=<dsn> \
  SENTRY_ENVIRONMENT=final-validation-after \
  node experiments/run-final.js after
```

Raw results live in `experiments/results-final-before.json`,
`experiments/results-final-after.json`, and
`experiments/results-blind-2026-12-20.json`.

## Honest notes

- Reasoning is a real Gemini model on the free tier. An earlier version
  traced a local deterministic rule engine as if it were a model
  (estimated tokens, millisecond "inference"); the audit and rebuild are
  documented in `docs/AUDIT-LLM.md`. The rule engine remains only as an
  experiment baseline with estimated tokens, clearly labelled.
- Tool Calls are zero in the text-scenario validation runs because those
  fixtures run through `analyzeText()` with tools deliberately disabled;
  tool execution is proven on the URL path (see Figure 1 in the article).
- Duplicate URLs hit an in-memory source cache (one fetch + one cache
  hit measured). No token saving from the cache was measured, so none is
  claimed.
- Technical success is not verdict accuracy: the before run had zero
  errors and successful Sentry flushes, yet scored only 18/40.

## Publication assets

- Article (publication-ready draft): `docs/DEV-ARTICLE-FINAL-DRAFT.md`
- Cover: `docs/cover.png` (1600×900)
- Demo video: `docs/demo.mp4` (25.5s, 1280×720, H.264)
- Dashboard screenshot: `docs/dashboard.png`
- Sentry evidence screenshots: `docs/screenshots/`
- Evidence audit: `docs/FINAL-EVIDENCE-REVIEW.md`
- Publication checklist: `docs/PUBLICATION-CHECKLIST.md`

Status: local release candidate. Not published, not submitted, repository
not public. No license has been chosen yet.
