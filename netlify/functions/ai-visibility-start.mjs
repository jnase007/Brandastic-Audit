import {
  clientIp,
  engineStatus,
  enforceIpLimit,
  json,
  killSwitchOn,
  numEnv,
  readCache,
  readDailySpend,
  readJson,
  validateInput,
  writeJson,
} from "./lib/visibility.mjs";

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  if (killSwitchOn()) {
    return json({ error: "Instant AI visibility checks are paused. Request a full audit instead.", code: "KILL_SWITCH" }, 503);
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Send JSON with name, city, and category." }, 400);
  }
  if (cleanBot(body)) return json({ error: "Rejected." }, 400);

  const parsed = validateInput(body);
  if (parsed.error) return json({ error: parsed.error }, 400);

  const engines = engineStatus();
  if (!engines.any) {
    return json(
      {
        error: "Live AI checks are not configured yet. Add the listed API keys in Netlify, then retry.",
        code: "NO_KEYS",
        missing: engines.missing,
      },
      503
    );
  }

  const ip = clientIp(req, context);
  const limited = await enforceIpLimit(ip);
  if (!limited.ok) {
    return json({ error: "Too many checks from this network. Try again later.", code: "RATE_LIMIT" }, 429);
  }

  const cached = await readCache(parsed.input);
  if (cached) {
    return json({ status: "complete", cached: true, report: cached });
  }

  const daily = await readDailySpend();
  if (daily.usd >= numEnv("AI_VISIBILITY_DAILY_USD_CAP", 25)) {
    return json({ error: "Today's check budget is used up. Request a full audit instead.", code: "DAILY_CAP" }, 429);
  }

  const jobId = crypto.randomUUID();
  const job = {
    id: jobId,
    status: "queued",
    input: parsed.input,
    createdAt: new Date().toISOString(),
    progress: { completed: 0, total: 0 },
  };
  await writeJson(`job:${jobId}`, job);

  const origin = new URL(req.url).origin;
  const runUrl = `${origin}/.netlify/functions/ai-visibility-run`;
  context.waitUntil(
    fetch(runUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId }),
    }).catch(async (error) => {
      const current = (await readJson(`job:${jobId}`)) || job;
      current.status = "error";
      current.error = String(error.message || error);
      await writeJson(`job:${jobId}`, current);
    })
  );

  return json({ status: "queued", jobId, cached: false });
};

function cleanBot(body) {
  return Boolean(body && String(body.company_website_confirm || "").trim());
}

export const config = {
  path: "/api/ai-visibility/start",
  method: ["POST"],
  rateLimit: {
    action: "rate_limit",
    aggregateBy: "ip",
    windowSize: 60,
    windowLimit: 6,
  },
};
