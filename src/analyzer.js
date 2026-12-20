import { invokeAgent, toolSpan, modelSpan, traceLog } from "./tracing.js";
import { chatCompletion, LLM_MODEL, LLM_PROVIDER } from "./llm.js";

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

// LEGACY deterministic rule engine, kept only as the Phase-4 experiment
// baseline. It is NOT an LLM and is no longer used by analyze()/analyzeText(),
// which call a real Gemini model (see runAgent below).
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

// Date is injected at call time: final-validation traces showed the model
// judging expired listings as GO because it did not know "today".
const systemPrompt = () => `You are OpportunityLens, an agent that evaluates paid opportunities
(jobs, competitions, grants, freelance) for a builder based in Indonesia.
Today's date is ${new Date().toISOString().slice(0, 10)}. A deadline before today is expired.
Use the fetch_official_source tool to read the official page before judging a URL.
Evaluate: deadline validity, geographic eligibility for Indonesia, reward amount,
payout route, hidden costs (entry fee, deposit, bond, stake, KYC, trial, subscription,
minimum withdrawal, credits/gift cards/points instead of cash, paused/closed/waitlist
registration), competition type (direct payment vs ranking), and AI policy.
Apply this verdict policy exactly:
- NO-GO only for hard fails: deadline already passed; Indonesia excluded or restricted
  to residents/citizens of specific other countries; AI explicitly banned or human-only;
  paying a fee to unlock earnings/withdrawals.
- HOLD when any warning or unknown exists: deposit/bond/stake, entry fee, KYC or identity
  verification at any stage (including winner-only), trial/subscription, reward in
  credits/gift cards/points, minimum withdrawal, paused or waitlist registration,
  ranking/leaderboard/top-N competition, or unknown deadline, payout route, eligibility,
  or AI policy. Vague listings with no concrete terms are HOLD, not NO-GO.
- GO only when all are evidenced: future deadline, worldwide or Indonesia-eligible,
  cash reward amount, named payout route (USDC, USDT, PayPal, wire, bank transfer all
  count), AI-assisted work allowed, and no warnings above. "Worldwide" evidences
  eligibility; a named payout currency/rail evidences payout.
Reply with ONLY a JSON object, no markdown:
{"verdict":"GO|HOLD|NO-GO","confidence":0-100,"deadline":"ISO date or null",
"checks":[{"name":"...","status":"pass|warn|fail|unknown","evidence":"short quote or fact"}]}`;

const TOOLS = [{
  type: "function",
  function: {
    name: "fetch_official_source",
    description: "Fetch and extract text from an official opportunity page URL",
    parameters: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
  },
}];

function parseVerdict(content) {
  const match = String(content || "").match(/\{[\s\S]*\}/);
  if (!match) throw new Error("LLM reply contained no JSON verdict");
  const parsed = JSON.parse(match[0]);
  if (!["GO", "HOLD", "NO-GO"].includes(parsed.verdict)) throw new Error(`Invalid verdict: ${parsed.verdict}`);
  return {
    verdict: parsed.verdict,
    confidence: Math.max(0, Math.min(100, Number(parsed.confidence) || 0)),
    deadline: parsed.deadline ?? null,
    checks: Array.isArray(parsed.checks) ? parsed.checks : [],
  };
}

// Real agent loop: LLM decides tool calls, tools execute, LLM produces verdict.
// Every chat span wraps an actual Gemini API call with provider-reported usage.
async function runAgent(userPrompt, { allowTools = true } = {}) {
  const messages = [
    { role: "system", content: systemPrompt() },
    { role: "user", content: userPrompt },
  ];
  const totals = { input: 0, output: 0, modelCalls: 0, toolCalls: 0 };
  for (let step = 0; step < 4; step++) {
    const out = await modelSpan(LLM_MODEL, LLM_PROVIDER, () =>
      chatCompletion(messages, allowTools ? TOOLS : undefined));
    totals.modelCalls++;
    totals.input += out.usage.inputTokens ?? 0;
    totals.output += out.usage.outputTokens ?? 0;
    const toolCalls = out.message.tool_calls || [];
    if (!toolCalls.length) {
      return { ...parseVerdict(out.message.content), totals };
    }
    messages.push(out.message);
    for (const call of toolCalls) {
      totals.toolCalls++;
      const args = JSON.parse(call.function.arguments || "{}");
      const text = await toolSpan(call.function.name, async () => {
        if (call.function.name !== "fetch_official_source") throw new Error(`Unknown tool ${call.function.name}`);
        return fetchSource(args.url);
      });
      messages.push({ role: "tool", tool_call_id: call.id, content: text.slice(0, 12000) });
    }
  }
  throw new Error("Agent exceeded 4 steps without a verdict");
}

export async function analyze(url) {
  traceLog.length = 0;
  return invokeAgent(async () => {
    const { totals, ...result } = await runAgent(
      `Evaluate this opportunity for an Indonesia-based builder. Fetch the official source first: ${url}`);
    return { url, ...result, model: LLM_MODEL,
      tokens: { input: totals.input, output: totals.output, estimated: false },
      modelCalls: totals.modelCalls, toolCalls: totals.toolCalls,
      costNote: "Gemini free tier; token usage reported by provider.",
      traces: [...traceLog] };
  });
}

export async function analyzeText(text) {
  traceLog.length = 0;
  return invokeAgent(async () => {
    const { totals, ...result } = await runAgent(
      `Evaluate this opportunity listing text for an Indonesia-based builder:\n\n${text}`,
      { allowTools: false });
    return { ...result, model: LLM_MODEL,
      tokens: { input: totals.input, output: totals.output, estimated: false },
      modelCalls: totals.modelCalls, toolCalls: totals.toolCalls,
      traces: [...traceLog] };
  });
}
