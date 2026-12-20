# OpportunityLens AI

An AI agent that evaluates job, competition, grant and freelance opportunities
from their official source URL: deadline validation, geographic eligibility,
reward and payout verification, hidden-cost detection, competition assessment,
and an evidence-based GO / HOLD / NO-GO verdict with confidence score.

Every run is traced with **Sentry Agent Tracing** manual `gen_ai` spans:
`invoke_agent OpportunityLens` → `execute_tool fetch_official_source` →
`chat gemini-flash-lite-latest` (real Gemini free-tier calls; the model
decides the tool call), with provider-reported token usage, latency and
error types.
No credentials or personal data are attached to telemetry (`sendDefaultPii: false`
plus an attribute scrubber).

## Run
```bash
npm install
GEMINI_API_KEY=<free AI Studio key> SENTRY_DSN=<your free Sentry DSN> npm start
npm test                                       # unit tests
npm run experiment                             # 20-scenario evaluation
```
Without `SENTRY_DSN` the app still runs and logs the same trace structure
locally; with it, traces appear in Sentry Dashboards → AI Agents.

## Honest notes
- Reasoning is a real Gemini model (free tier). An earlier version used a
  local rule engine with estimated tokens; the honest audit and fix are in
  docs/AUDIT-LLM.md. The rule engine remains only as experiment baseline.
- Experiment: 20 scenarios, accuracy improved 16/20 → 20/20 after fixing
  bugs the traces exposed (see docs/EXPERIMENT.md).
