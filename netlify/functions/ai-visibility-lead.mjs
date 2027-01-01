import { cleanText, enforceEmailLimit, json, readJson, writeJson } from "./lib/visibility.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Send JSON with email." }, 400);
  }
  if (String(body.company_website_confirm || "").trim()) return json({ error: "Rejected." }, 400);

  const email = cleanText(body.email, 120).toLowerCase();
  const name = cleanText(body.name, 80);
  const jobId = cleanText(body.jobId, 40);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email." }, 400);

  const limited = await enforceEmailLimit(email);
  if (!limited.ok) return json({ error: "This email already requested several scores today.", code: "RATE_LIMIT" }, 429);

  const job = jobId ? await readJson(`job:${jobId}`) : null;
  const lead = {
    email,
    name,
    jobId: job?.id || null,
    business: job?.input || null,
    score: job?.report?.score ?? null,
    createdAt: new Date().toISOString(),
  };
  await writeJson(`lead:${Date.now()}:${email}`, lead);

  const recipients = ["justin@brandastic.com", "leads@brandastic.com"];
  await Promise.all(
    recipients.map((addr) =>
      fetch(`https://formsubmit.co/ajax/${addr}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: name || lead.business?.name || "",
          email,
          business: lead.business?.name || "",
          city: lead.business?.city || "",
          category: lead.business?.category || "",
          website: lead.business?.website || "",
          score: lead.score,
          _subject: `AI visibility score lead: ${lead.business?.name || email}`,
        }),
      }).catch(() => null)
    )
  );

  return json({ ok: true });
};

export const config = {
  path: "/api/ai-visibility/lead",
  method: ["POST"],
  rateLimit: {
    action: "rate_limit",
    aggregateBy: "ip",
    windowSize: 60,
    windowLimit: 8,
  },
};
