# Release candidate — OpportunityLens AI (local, 2026-12-20)

Status: **local release candidate only.** Code frozen at commit `9be5789`
(`src/`, `tests/`, `public/`, package files unchanged). Not published, not
submitted, repository not public. Everything below the approval line needs
Yusuf's explicit approval.

## Final editorial corrections applied

1. Grammar fixed: "an 18/40 agent".
2. Payout limitation strengthened: payout currency alone does not
   establish a payment method or payout accessibility; the policy wording
   no longer says a named currency evidences a payout route.
3. Cache claim corrected: one fetch + one cache hit measured; no token
   saving measured, none claimed. Static-policy caching is listed only as
   a future target requiring its own measurement.
4. Opening rewritten: Sentry traces alone showed healthy runs; verdict
   errors became visible only by combining traces with labelled logs.
5. Superseded `DEV-ARTICLE-DRAFT.md` marked do-not-publish and given the
   same payout/cache corrections.

## Release candidate contents

- `README.md` — rewritten: cover, dashboard screenshot, results table
  (18/40 → 39/40, blind 10/10), payout limitation, env-var table, run /
  test / experiment instructions, honest notes, asset index.
- `docs/DEV-ARTICLE-FINAL-DRAFT.md` — publication-ready article; only
  placeholders are the approval-gated demo link and public repo link.
- `docs/cover.png` (1600×900), `docs/dashboard.png` (1280×720),
  `docs/demo.mp4` (25.5s, 1280×720, H.264),
  `docs/screenshots/` (6 article figures + 2 extra crops).
- Raw experiment logs in `experiments/`; evidence audit in
  `docs/FINAL-EVIDENCE-REVIEW.md`; checklist in
  `docs/PUBLICATION-CHECKLIST.md`.

## Clean-install test (fresh copy, no node_modules)

- `npm ci` — OK, 21 packages.
- `npm test` — 3/3 pass.
- Server smoke test without credentials: `GET /` → 200,
  `POST /api/analyze` with a bad URL → 400 with a clear error.
- Full analysis path needs the user's own `GEMINI_API_KEY` (free tier);
  Sentry tracing needs their own `SENTRY_DSN`. Neither is in the repo.

## Final privacy audit

- Secret-pattern scan (Sentry ingest DSN, Google/GitHub/OpenAI-style keys,
  private-key blocks, password/API-key assignments): no matches.
- No `.env` file; `.env` and `node_modules/` gitignored.
- No personal identifiers (email, phone) in text files.
- Article screenshot crops exclude phone/browser chrome, egress geo, and
  long attribute panels. Originals must not be published.

## Still needed from Yusuf (approval-gated)

1. DEV account: confirm username (create free account at dev.to if none).
   Only the username is needed here — never the password.
2. Approval to publish the article on DEV with cover + 6 figures and the
   `#sentrychallenge` tag.
3. Approval to create/push the public repository (and choose a license —
   none chosen yet), then replace the repo placeholder in the article.
4. Demo video upload destination/link, then replace the demo placeholder.
5. Final DEV preview read-through before publish/submit.
6. Deadline: 28 Dec 2026 14:59 WIB; internal target 25 Dec 2026.
