# Publication checklist — OpportunityLens AI (2026-12-20)

Status: publication-ready draft; code frozen; **not published, not
submitted, repository not public**. Nothing below may proceed without
Yusuf's approval.

## Done

- [x] Real Gemini agent loop; Sentry `gen_ai.invoke_agent`, `gen_ai.chat`,
  and `gen_ai.execute_tool` spans with provider token usage.
- [x] Raw-log results recomputed: before 18/40, after 39/40, blind 10/10,
  zero technical errors in all three runs.
- [x] Six real Sentry screenshots integrated with captions and evidence
  index (tool execution, AI Agents Overview, identical-scenario
  before/after, blind test, remaining miss).
- [x] Identical expired-listing scenario documented expected vs actual
  with before/after trace IDs.
- [x] Remaining ranking miss, tuning-set leakage caveat, Tool Calls = 0
  explanation, technical-success vs verdict-accuracy distinction, and
  accuracy/latency/token tradeoff documented.
- [x] Payout limitation added: a named currency evidences a stated route
  only; it does not guarantee payout accessibility from Indonesia.
- [x] Privacy audit: article screenshot crops exclude phone/browser
  chrome, egress geo, and long attribute panels; no DSN/API key/email/
  password in crops or tracked repository files. Do not publish originals.
- [x] No TODO/TBD/screenshot placeholders remain in the article. The only
  placeholders are the two approval-gated publishing links below.
- [x] Cover, dashboard screenshot, and 25.5s demo video exist locally.
- [x] Final editorial corrections (2026-12-20): "an 18/40" grammar;
  payout currency alone does not establish a payment method or payout
  accessibility; cache token-saving claim removed (unmeasured); opening
  states verdict errors were found by combining Sentry traces with
  labelled logs. Superseded draft marked do-not-publish.
- [x] Local release candidate: README rewritten (results table, env vars,
  assets, honest notes); clean-install test from a fresh copy —
  `npm ci` OK (21 packages), unit tests 3/3, server smoke test
  `GET /` 200 and bad-URL `POST /api/analyze` 400 without credentials.
- [x] Final privacy audit: no DSN/API-key/password patterns, no `.env`,
  no personal identifiers in text files; code (`src/`, `tests/`,
  `public/`, package files) unchanged from frozen commit.

## Remaining (approval-gated)

- [ ] Yusuf approval to publish.
- [ ] DEV username/account confirmation; paste final draft into DEV,
  upload cover + six figures, keep `#sentrychallenge` tag.
- [ ] Approval to create/push public repository; replace repository
  placeholder with the public URL and re-check judge setup from a clean
  clone (`npm install`, `GEMINI_API_KEY`, `SENTRY_DSN`, `npm start`).
- [ ] Upload demo video; replace demo placeholder with the public link.
- [ ] Final read-through in DEV preview (figures render, captions match,
  no placeholder text remains) before pressing publish/submit.
- [ ] Submit before 28 Dec 2026 14:59 WIB (internal target 25 Dec).

Final draft: `docs/DEV-ARTICLE-FINAL-DRAFT.md`
Evidence audit: `docs/FINAL-EVIDENCE-REVIEW.md`
