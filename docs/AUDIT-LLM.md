# Honest audit — Sentry integration (2026-12-20)

## Findings on the previous implementation (commit f288049)
1. **Not LLM inference.** `reason()` in src/analyzer.js was a deterministic
   regex rule engine, labelled `opportunitylens-rules-v1`.
2. **`gen_ai.chat` did not wrap a real model call.** It wrapped the local
   `reason()` function. No provider API was contacted.
3. **Token usage was estimated**, chars/4 heuristic in src/tracing.js,
   not provider-reported.
4. **Tool calls:** `fetch_official_source` really executed in `analyze()`,
   but the traced experiments called `reason()` directly on scenario text,
   so those traces had only invoke_agent + chat spans (2 spans).
5. **Millisecond duration** because regex evaluation is local CPU work;
   there was no network inference to wait for.

Verdict: that version did not meet the spirit of the Sentry Agent Tracing
Challenge, which expects a real AI agent with model/tool/token traces.

## Fix (this commit)
- Real agent loop in `analyze()`/`analyzeText()`: Gemini
  (`gemini-flash-lite-latest`, free tier) via OpenAI-compatible API.
  The model decides to call `fetch_official_source`; the tool executes;
  the model returns the verdict JSON.
- `gen_ai.chat` spans now wrap actual provider calls; `gen_ai.usage.*`
  comes from the provider response (`estimated: false`).
- Legacy rule engine kept only as experiment baseline, renamed
  `legacy_rules_evaluate`, no longer emitted as `gen_ai.chat`.
- Credential routes: `GEMINI_API_KEY` env for users/judges, or a local
  credential-vault bridge (`OPPORTUNITYLENS_LLM_BRIDGE`) that makes the
  identical provider call without the key entering this process.

## Live verification (environment=llm-real, flushed ok)
Trace `ffd876c65fb64260b8c91b66e83596c3`: official Sentry challenge URL —
chat 1304ms → execute_tool fetch_official_source 856ms → chat 1571ms,
2 model calls, 1 tool call, provider tokens 2467 in / 251 out, verdict GO.
Plus 3 listing-text cases (NO-GO / NO-GO / GO), each 1 real model call
~1.3–1.7s with provider token counts. Full data: experiments/results-llm.json.
No simulated calls, no fabricated usage, no artificial latency.
