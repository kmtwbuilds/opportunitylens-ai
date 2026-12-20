import { invokeAgent, toolSpan, modelSpan, traceLog } from "./tracing.js";

const cache = new Map(); // url -> {text, at}; prevents duplicate fetches (wasted tokens)
export const stats = { fetches: 0, cacheHits: 0, retries: 0 };

export async function fetchSource(url, { retries = 2 } = {}) {
  if (cache.has(url)) { stats.cacheHits++; return cache.get(url); }
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      stats.fetches++;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { "user-agent": "OpportunityLens/1.0" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const text = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 20000);
      cache.set(url, text);
      return text;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) { stats.retries++; await new Promise(r => setTimeout(r, 300 * (attempt + 1))); }
    }
  }
  throw lastErr;
}

// Deterministic local reasoning model. Honest label: rule-based, no external LLM.
export function reason(text, now = new Date(), { legacy = false } = {}) {
  const t = text.toLowerCase();
  const checks = [];
  const add = (name, status, evidence) => checks.push({ name, status, evidence });

  const deadlineMatch = text.match(/(?:deadline|ends?|closes?|until)[^.\n]{0,60}?(\d{4}-\d{2}-\d{2}|(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2},?\s+\d{4})/i);
  let deadline = null;
  if (deadlineMatch) {
    deadline = new Date(deadlineMatch[1]);
    add("Deadline", deadline > now ? "pass" : "fail", `${deadlineMatch[1]} vs today ${now.toISOString().slice(0, 10)}`);
  } else add("Deadline", "unknown", "No explicit deadline found in source text");

  const excluded = /(not eligible|excluded|void in|residents of)[^.\n]{0,120}indonesia/i.test(text) || /\bonly\b[^.\n]{0,40}residents|residents only/i.test(text);
  const worldwide = /worldwide|global|open to all|any country/i.test(text);
  add("Geographic eligibility (Indonesia)", excluded ? "fail" : worldwide ? "pass" : "unknown",
    excluded ? "Indonesia named in exclusion wording" : worldwide ? "Worldwide wording found" : "Country eligibility not stated");

  const reward = text.match(/\$\s?([\d,]+(?:\.\d+)?)\s*(usd|usdc|usdt)?/i);
  add("Reward", reward ? "pass" : "unknown", reward ? `Stated amount $${reward[1]}` : "No cash amount found");
  add("Payout route", /paypal|bank transfer|usdc|usdt|wire/i.test(t) ? "pass" : "unknown",
    /paypal|bank transfer|usdc|usdt|wire/i.test(t) ? "Payout rail named" : "Payout rail not stated");

  const hidden = [];
  if (/entry fee|deposit|bond|stake/i.test(t)) hidden.push("fee/deposit/bond wording");
  if (/kyc|identity verification|passport/i.test(t)) hidden.push("KYC wording");
  if (/trial|subscription/i.test(t)) hidden.push("trial/subscription wording");
  if (/minimum (?:withdraw|payout)/i.test(t)) hidden.push("minimum withdrawal");
  if (/registration (?:is )?paused|applications? (?:are )?closed|waitlist/i.test(t)) hidden.push("registration paused/closed");
  if (!legacy && /credits|gift card|points/i.test(t)) hidden.push("reward in credits, not cash");
  add("Hidden costs", hidden.length ? "warn" : "pass", hidden.join(", ") || "None detected");

  add("Competition type", /ranking|leaderboard|top \d+|winners? (?:will|receive)/i.test(t) ? "warn" : "pass",
    /ranking|leaderboard|top \d+/i.test(t) ? "Ranking competition wording" : "Direct-payment wording or unstated");
  const aiBanned = legacy ? /ai (?:is )?(?:prohibited|banned)/i.test(t) && !/ai allowed/i.test(t) : /no ai|ai (?:is )?(?:prohibited|not allowed|banned)|human.only/i.test(t);
  add("AI allowed", aiBanned ? "fail" : /ai (?:is )?allowed|ai-assisted|use of ai/i.test(t) ? "pass" : "unknown",
    aiBanned ? "AI explicitly prohibited" : /ai (?:is )?allowed/i.test(t) ? "AI explicitly allowed" : "AI policy not stated");

  const fails = checks.filter(c => c.status === "fail").length;
  const warns = checks.filter(c => c.status === "warn").length;
  const unknowns = checks.filter(c => c.status === "unknown").length;
  const criticalUnknown = !legacy && checks.some(c => ["Deadline", "Payout route"].includes(c.name) && c.status === "unknown");
  const verdict = fails ? "NO-GO" : warns || unknowns >= 2 || criticalUnknown ? "HOLD" : "GO";
  const confidence = Math.max(10, 100 - fails * 30 - warns * 12 - unknowns * 15);
  return { verdict, confidence, checks, deadline: deadline?.toISOString() ?? null };
}

export async function analyze(url) {
  traceLog.length = 0;
  return invokeAgent(async () => {
    const text = await toolSpan("fetch_official_source", () => fetchSource(url));
    const { result, inputTokens, outputTokens } = await modelSpan("opportunitylens-rules-v1", text, async () => reason(text));
    return { url, ...result, tokens: { input: inputTokens, output: outputTokens, estimated: true },
      costUsd: 0, costNote: "Local rule model: $0 inference. Token counts are chars/4 estimates.",
      traces: [...traceLog] };
  });
}
