// Vercel serverless adapter for POST /api/analyze.
// Reuses the same analyzer as src/server.js; credentials come only from
// Vercel environment variables (GEMINI_API_KEY, SENTRY_DSN).
import { analyze } from "../src/analyzer.js";
import { flushSentry } from "../src/tracing.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const url = body?.url;
    if (!/^https?:\/\//.test(url || "")) throw new Error("URL must start with http(s)://");
    const out = await analyze(url);
    await flushSentry(5000);
    res.status(200).json(out);
  } catch (err) {
    await flushSentry(5000).catch(() => {});
    res.status(400).json({ error: err.message });
  }
}
