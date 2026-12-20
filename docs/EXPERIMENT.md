# Phase 4 Experiment — before/after
20 scenarios (expired listings, excluded countries, deposit bonds, KYC gates,
credits-as-reward, minimum-withdrawal traps, AI bans, ranking competitions).
Full data: experiments/results-before.json, experiments/results-after.json.

Before: 16/20 correct verdicts. Failures found by inspecting per-scenario traces:
1. "No AI allowed" was read as AI-allowed (regex order bug) → false GO.
2. Reward paid in platform credits was not flagged as a hidden cost → false GO.
3. Unknown deadline or unknown payout rail still allowed GO.
Fixes: banned-AI check runs first; credits/gift-card/points flagged;
critical unknowns force HOLD.
After: 20/20. Unit tests 3/3.
Duplicate-fetch waste: same URL analyzed twice = 1 fetch + 1 cache hit
(fetchStats in results), so no repeated token spend on identical sources.
Retries: bounded at 2 with backoff, counted in stats and visible as error spans.
