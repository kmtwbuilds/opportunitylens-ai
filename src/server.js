import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { analyze } from "./analyzer.js";
import { sentryEnabled } from "./tracing.js";

const port = process.env.PORT || 4173;
createServer(async (req, res) => {
  if (req.url === "/api/analyze" && req.method === "POST") {
    let body = ""; for await (const c of req) body += c;
    try {
      const { url } = JSON.parse(body);
      if (!/^https?:\/\//.test(url)) throw new Error("URL must start with http(s)://");
      const out = await analyze(url);
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(out));
    } catch (err) {
      res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: err.message }));
    }
    return;
  }
  const html = await readFile(new URL("../public/index.html", import.meta.url));
  res.writeHead(200, { "content-type": "text/html" }).end(html);
}).listen(port, () => console.log(`OpportunityLens http://localhost:${port} sentry=${sentryEnabled}`));
