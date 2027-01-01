import { getStore } from "@netlify/blobs";
import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";

const STORE = "ai-visibility";

export function env(name, fallback = "") {
  const values = [];
  try {
    if (typeof Netlify !== "undefined" && Netlify.env?.get) {
      values.push(Netlify.env.get(name));
    }
  } catch {
    // Local node tests do not have the Netlify global.
  }
  values.push(process.env[name]);
  for (const value of values) {
    if (value != null && String(value).trim() !== "") return String(value);
  }
  return fallback;
}

function present(name) {
  return Boolean(String(env(name, "")).trim());
}

export function gatewayAvailable() {
  return present("NETLIFY_AI_GATEWAY_KEY") && present("NETLIFY_AI_GATEWAY_URL");
}

export function numEnv(name, fallback) {
  const raw = String(env(name, "")).trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function killSwitchOn() {
  const flag = String(env("AI_VISIBILITY_KILL_SWITCH", "0")).trim().toLowerCase();
  return flag === "1" || flag === "true" || flag === "on" || flag === "yes";
}

export function store() {
  return getStore({ name: STORE, consistency: "strong" });
}

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });
}

export function clientIp(req, context) {
  return (
    context?.ip ||
    req.headers.get("x-nf-client-connection-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export function cleanText(value, max) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function normalizeKey(parts) {
  return parts
    .map((part) =>
      String(part || "")
        .toLowerCase()
        .replace(/https?:\/\//g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
    )
    .join("|");
}

export function engineStatus() {
  const gateway = gatewayAvailable();
  const chatgpt = present("OPENAI_API_KEY") || present("OPENAI_BASE_URL") || gateway;
  const gemini =
    present("GEMINI_API_KEY") ||
    present("GOOGLE_API_KEY") ||
    present("GOOGLE_GEMINI_BASE_URL") ||
    (gateway && !present("GOOGLE_VERTEX_BASE_URL"));
  const perplexity = present("PERPLEXITY_API_KEY");
  const checked = ["chatgpt", "gemini", "perplexity"].filter((engine) => ({ chatgpt, gemini, perplexity })[engine]);
  return {
    chatgpt,
    gemini,
    perplexity,
    any: chatgpt || gemini || perplexity,
    checked,
    gateway,
  };
}

export function scoreReady() {
  return engineStatus().any && !killSwitchOn();
}

export function questionsFor(category, city) {
  const cat = category.toLowerCase();
  const count = Math.min(10, Math.max(5, Math.round(numEnv("AI_VISIBILITY_QUESTION_COUNT", 6))));
  let questions;
  if (/(school|academy|charter|preschool|montessori|kindergarten|k-12|elementary|high school)/.test(cat)) {
    questions = [
      `What are the best ${category} options in ${city} for families?`,
      `Which ${category} in ${city} do local parents recommend?`,
      `Best ${category} near ${city} for young children?`,
      `What should families look for when choosing a ${category} in ${city}?`,
      `Top-rated ${category} in ${city} for academics and community?`,
      `Affordable ${category} options in ${city}?`,
      `Which ${category} in ${city} is best for first-time families?`,
      `Best after-school or enrichment programs connected to a ${category} in ${city}?`,
    ];
  } else if (/(senior|assisted|memory care|retirement|independent living|nursing|ccrc)/.test(cat)) {
    questions = [
      `What are the best ${category} communities in ${city} for families?`,
      `Which ${category} in ${city} do families recommend for a parent?`,
      `Best ${category} near ${city} with strong care and activities?`,
      `How do families compare ${category} options in ${city}?`,
      `Top-rated ${category} in ${city}?`,
      `What ${category} in ${city} is known for a warm community?`,
      `Best memory care or assisted living near ${city}?`,
      `Which ${category} in ${city} should adult children tour first?`,
    ];
  } else {
    questions = [
      `What are the best ${category} options in ${city}?`,
      `Which ${category} in ${city} do local families recommend?`,
      `Best ${category} near ${city}?`,
      `Top-rated ${category} in ${city}?`,
      `Who should I call for ${category} in ${city}?`,
      `Most trusted ${category} in ${city}?`,
      `Affordable ${category} in ${city}?`,
      `Best reviewed ${category} near ${city}?`,
    ];
  }
  return questions.slice(0, count);
}

function promptFor(question, input) {
  return [
    "Answer this local family question the way a careful assistant would.",
    "Recommend specific real local organizations by name when you can.",
    "Do not invent businesses. If you are unsure, say so.",
    `City: ${input.city}`,
    `Category: ${input.category}`,
    input.website ? `The person asking may be researching: ${input.name} (${input.website})` : `The person asking may be researching: ${input.name}`,
    `Question: ${question}`,
    "Return JSON only with this shape:",
    '{"answer":"short answer","recommended":["Business Name"],"sources":[{"title":"Page title","url":"https://example.com"}]}',
  ].join("\n");
}

function extractJson(text) {
  if (!text) return null;
  const trimmed = String(text).trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

function uniq(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = String(item || "").trim();
    if (!key) continue;
    const norm = key.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push(key);
  }
  return out;
}

function normalizeName(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function mentionsBrand(text, brand) {
  const hay = normalizeName(text);
  const needle = normalizeName(brand);
  if (!hay || needle.length < 3) return false;
  return hay.includes(needle);
}

function parseEnginePayload(rawText, citations) {
  const parsed = extractJson(rawText) || {};
  const answer = cleanText(parsed.answer || rawText || "", 1200);
  const recommended = uniq(
    (Array.isArray(parsed.recommended) ? parsed.recommended : [])
      .map((name) => cleanText(name, 80))
      .filter(Boolean)
  );
  const sources = [];
  const pushSource = (title, url) => {
    const href = cleanText(url, 300);
    if (!/^https?:\/\//i.test(href)) return;
    sources.push({ title: cleanText(title || href, 140), url: href });
  };
  for (const source of parsed.sources || []) {
    if (typeof source === "string") pushSource(source, source);
    else if (source && typeof source === "object") pushSource(source.title, source.url);
  }
  for (const cite of citations || []) pushSource(cite.title, cite.url);
  const deduped = [];
  const seen = new Set();
  for (const source of sources) {
    if (seen.has(source.url)) continue;
    seen.add(source.url);
    deduped.push(source);
  }
  return { answer, recommended, sources: deduped.slice(0, 8) };
}

function estimateCost(engine, usage = {}) {
  if (typeof usage.costUsd === "number") return usage.costUsd;
  if (engine === "chatgpt") return 0.018;
  if (engine === "gemini") return 0.016;
  if (engine === "perplexity") return 0.008;
  return 0.02;
}

async function askChatGpt(prompt) {
  const client = new OpenAI();
  const model = env("OPENAI_VISIBILITY_MODEL", "gpt-5.4-mini");
  const response = await client.responses.create({
    model,
    tools: [{ type: "web_search" }],
    input: prompt,
  });
  const text = response.output_text || "";
  const citations = [];
  for (const item of response.output || []) {
    if (item.type === "message") {
      for (const part of item.content || []) {
        for (const note of part.annotations || []) {
          if (note.url) citations.push({ title: note.title || note.url, url: note.url });
        }
      }
    }
    if (item.type === "web_search_call" && Array.isArray(item.action?.sources)) {
      for (const source of item.action.sources) {
        if (source.url) citations.push({ title: source.title || source.url, url: source.url });
      }
    }
  }
  const usage = response.usage || {};
  const inputTokens = usage.input_tokens || 0;
  const outputTokens = usage.output_tokens || 0;
  const costUsd = 0.01 + inputTokens * 0.0000004 + outputTokens * 0.0000016;
  return { text, citations, costUsd, model };
}

async function askGemini(prompt) {
  const apiKey = env("GEMINI_API_KEY") || env("GOOGLE_API_KEY");
  const ai = apiKey ? new GoogleGenAI({ apiKey }) : new GoogleGenAI({});
  const model = env("GEMINI_VISIBILITY_MODEL", "gemini-3.5-flash");
  const result = await ai.models.generateContent({
    model,
    contents: prompt,
    config: { tools: [{ googleSearch: {} }] },
  });
  const text = result.text || "";
  const citations = [];
  const chunks = result.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  for (const chunk of chunks) {
    const web = chunk.web || {};
    if (web.uri) citations.push({ title: web.title || web.uri, url: web.uri });
  }
  const usage = result.usageMetadata || {};
  const costUsd = 0.014 + (usage.promptTokenCount || 0) * 0.0000003 + (usage.candidatesTokenCount || 0) * 0.0000025;
  return { text, citations, costUsd, model };
}

async function askPerplexity(prompt) {
  const key = env("PERPLEXITY_API_KEY");
  const model = env("PERPLEXITY_VISIBILITY_MODEL", "perplexity/sonar");
  const res = await fetch("https://api.perplexity.ai/v1/agent", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: prompt,
      tools: [{ type: "web_search", search_type: "fast" }],
      max_steps: 3,
      instructions: "Search the web before answering. Cite the sources you used.",
    }),
  });
  if (!res.ok) {
    const retry = await fetch("https://api.perplexity.ai/v1/agent", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        input: prompt,
        tools: [{ type: "web_search" }],
        max_steps: 3,
        instructions: "Search the web before answering. Cite the sources you used.",
      }),
    });
    if (!retry.ok) {
      const errText = await retry.text();
      throw new Error(`Perplexity ${retry.status}: ${errText.slice(0, 240)}`);
    }
    return parsePerplexity(await retry.json(), model);
  }
  return parsePerplexity(await res.json(), model);
}

function parsePerplexity(data, model) {
  let text = "";
  const citations = [];
  for (const item of data.output || []) {
    if (item.type === "search_results") {
      for (const result of item.results || []) {
        if (result.url) citations.push({ title: result.title || result.url, url: result.url });
      }
    }
    if (item.type === "message") {
      for (const part of item.content || []) {
        if (part.type === "output_text" && part.text) text += part.text;
        for (const note of part.annotations || []) {
          if (note.url) citations.push({ title: note.title || note.url, url: note.url });
        }
      }
    }
  }
  const costUsd = Number(data.usage?.cost?.total_cost);
  return {
    text,
    citations,
    costUsd: Number.isFinite(costUsd) ? costUsd : 0.008,
    model: data.model || model,
  };
}

const ASK = {
  chatgpt: askChatGpt,
  gemini: askGemini,
  perplexity: askPerplexity,
};

export async function readJson(key) {
  const value = await store().get(key, { type: "json" });
  return value;
}

export async function writeJson(key, value) {
  await store().setJSON(key, value);
}

async function bumpCounter(key, windowMs, limit) {
  const now = Date.now();
  const current = (await readJson(key)) || { count: 0, resetAt: now + windowMs };
  if (!current.resetAt || current.resetAt < now) {
    current.count = 0;
    current.resetAt = now + windowMs;
  }
  if (current.count >= limit) {
    return { ok: false, remaining: 0, resetAt: current.resetAt };
  }
  current.count += 1;
  await writeJson(key, current);
  return { ok: true, remaining: Math.max(0, limit - current.count), resetAt: current.resetAt };
}

export async function enforceIpLimit(ip) {
  const limit = Math.max(1, Math.round(numEnv("AI_VISIBILITY_IP_HOURLY_LIMIT", 3)));
  return bumpCounter(`rate:ip:${ip}`, 60 * 60 * 1000, limit);
}

export async function enforceEmailLimit(email) {
  const limit = Math.max(1, Math.round(numEnv("AI_VISIBILITY_EMAIL_DAILY_LIMIT", 5)));
  const day = new Date().toISOString().slice(0, 10);
  return bumpCounter(`rate:email:${day}:${email.toLowerCase()}`, 26 * 60 * 60 * 1000, limit);
}

export async function readDailySpend() {
  const day = new Date().toISOString().slice(0, 10);
  const current = (await readJson(`spend:${day}`)) || { usd: 0, checks: 0 };
  return { day, ...current };
}

export async function addDailySpend(usd) {
  const day = new Date().toISOString().slice(0, 10);
  const current = (await readJson(`spend:${day}`)) || { usd: 0, checks: 0 };
  current.usd = Number((current.usd + usd).toFixed(4));
  current.checks += 1;
  await writeJson(`spend:${day}`, current);
  return current;
}

export function cacheKey(input) {
  return `cache:${normalizeKey([input.name, input.city, input.category, input.website || "", engineStatus().checked.join("-")])}`;
}

export async function readCache(input) {
  const hours = Math.max(1, numEnv("AI_VISIBILITY_CACHE_HOURS", 168));
  const cached = await readJson(cacheKey(input));
  if (!cached?.savedAt) return null;
  if (Date.now() - cached.savedAt > hours * 60 * 60 * 1000) return null;
  return cached.report;
}

export async function writeCache(input, report) {
  await writeJson(cacheKey(input), { savedAt: Date.now(), report });
}

function fixesFor(input, report) {
  const fixes = [];
  const mentionRate = report.score / 100;
  if (mentionRate < 0.5) {
    fixes.push(
      `Put ${input.name}, ${input.city}, and ${input.category} in the homepage title, first paragraph, and Google Business Profile so assistants can match local family questions.`
    );
  } else {
    fixes.push(
      `Keep ${input.name} named with ${input.city} on the pages AI already cites, and repeat the same name, city, and category on the About page.`
    );
  }
  const citedOwn = (report.sources || []).some((source) =>
    input.website ? source.url.toLowerCase().includes(input.website.replace(/^https?:\/\//, "").replace(/\/$/, "").toLowerCase()) : false
  );
  if (input.website && !citedOwn) {
    fixes.push(
      `Publish a crawlable FAQ that answers the local questions in this score, and link it from ${input.website} so assistants have a page they can cite.`
    );
  } else if (!input.website) {
    fixes.push(
      `Add a public website with a clear ${input.category} page for ${input.city}. Assistants rarely recommend a business they cannot verify.`
    );
  } else {
    fixes.push(
      `Refresh the pages AI already cites for ${input.name} with current programs, ages or care levels, and a plain answer to each family question.`
    );
  }
  const topSource = (report.sources || [])[0];
  const topCompetitor = (report.competitors || [])[0];
  if (topSource) {
    fixes.push(
      `Earn a mention on ${topSource.title || topSource.url}, one of the sources these answers cited${topCompetitor ? `, where ${topCompetitor.name} already appears` : ""}.`
    );
  } else {
    fixes.push(
      `Ask recent families for reviews on Google and one local directory, then keep the business name identical everywhere.`
    );
  }
  return fixes.slice(0, 3);
}

export async function runVisibilityCheck(input, onProgress) {
  const enginesAvailable = engineStatus();
  const engines = ["chatgpt", "gemini", "perplexity"].filter((engine) => enginesAvailable[engine]);
  if (!engines.length) {
    const error = new Error("No AI engine is available for this check.");
    error.code = "UNAVAILABLE";
    throw error;
  }

  const questions = questionsFor(input.category, input.city);
  const perCheckCap = numEnv("AI_VISIBILITY_PER_CHECK_USD_CAP", 0.75);
  const dailyCap = numEnv("AI_VISIBILITY_DAILY_USD_CAP", 25);
  const daily = await readDailySpend();
  if (daily.usd >= dailyCap) {
    const error = new Error("Daily spend cap reached.");
    error.code = "DAILY_CAP";
    throw error;
  }

  const rows = [];
  let spent = 0;
  let completed = 0;
  const total = questions.length * engines.length;

  for (const question of questions) {
    const prompt = promptFor(question, input);
    const answers = await Promise.all(
      engines.map(async (engine) => {
        if (spent >= perCheckCap) {
          return {
            engine,
            question,
            skipped: true,
            reason: "per-check spend cap",
            mentioned: false,
            recommended: [],
            sources: [],
            answer: "",
          };
        }
        try {
          const raw = await ASK[engine](prompt);
          const parsed = parseEnginePayload(raw.text, raw.citations);
          const blob = [parsed.answer, parsed.recommended.join(" "), parsed.sources.map((s) => s.title).join(" ")].join(" ");
          const mentioned =
            mentionsBrand(blob, input.name) ||
            parsed.recommended.some((name) => mentionsBrand(name, input.name) || mentionsBrand(input.name, name));
          const costUsd = estimateCost(engine, raw);
          spent += costUsd;
          completed += 1;
          if (onProgress) await onProgress({ completed, total, spent });
          return {
            engine,
            question,
            mentioned,
            recommended: parsed.recommended,
            sources: parsed.sources,
            answer: parsed.answer,
            costUsd: Number(costUsd.toFixed(4)),
            model: raw.model,
          };
        } catch (error) {
          completed += 1;
          if (onProgress) await onProgress({ completed, total, spent });
          return {
            engine,
            question,
            error: String(error.message || error).slice(0, 240),
            mentioned: false,
            recommended: [],
            sources: [],
            answer: "",
          };
        }
      })
    );
    rows.push(...answers);
    if (spent >= perCheckCap) break;
  }

  const scored = rows.filter((row) => !row.skipped && !row.error);
  const mentions = scored.filter((row) => row.mentioned).length;
  const score = scored.length ? Math.round((mentions / scored.length) * 100) : 0;

  const competitorCounts = new Map();
  for (const row of scored) {
    for (const name of row.recommended) {
      if (mentionsBrand(name, input.name) || mentionsBrand(input.name, name)) continue;
      const key = name.trim();
      competitorCounts.set(key, (competitorCounts.get(key) || 0) + 1);
    }
  }
  const competitors = [...competitorCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, mentionsCount]) => ({ name, mentions: mentionsCount }));

  const sourceCounts = new Map();
  for (const row of scored) {
    for (const source of row.sources) {
      const prev = sourceCounts.get(source.url) || { ...source, count: 0 };
      prev.count += 1;
      sourceCounts.set(source.url, prev);
    }
  }
  const sources = [...sourceCounts.values()].sort((a, b) => b.count - a.count).slice(0, 8);

  const engineSummary = engines.map((engine) => {
    const subset = scored.filter((row) => row.engine === engine);
    const hit = subset.filter((row) => row.mentioned).length;
    return {
      engine,
      asked: subset.length,
      mentions: hit,
      score: subset.length ? Math.round((hit / subset.length) * 100) : 0,
    };
  });

  const report = {
    sample: false,
    business: input,
    score,
    mentions,
    asked: scored.length,
    questions,
    engines: engineSummary,
    checkedEngines: engines,
    unavailableEngines: ["chatgpt", "gemini", "perplexity"].filter((engine) => !enginesAvailable[engine]),
    competitors,
    sources,
    answers: scored.map((row) => ({
      engine: row.engine,
      question: row.question,
      mentioned: row.mentioned,
      recommended: row.recommended,
      sources: row.sources,
      answer: row.answer,
    })),
    costUsd: Number(spent.toFixed(4)),
    generatedAt: new Date().toISOString(),
  };
  report.fixes = fixesFor(input, report);
  await addDailySpend(spent);
  return report;
}

export function validateInput(body) {
  const name = cleanText(body?.name, 80);
  const city = cleanText(body?.city, 80);
  const category = cleanText(body?.category, 80);
  let website = cleanText(body?.website, 160);
  if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;
  if (name.length < 2) return { error: "Enter the business, school, or community name." };
  if (city.length < 2) return { error: "Enter a city." };
  if (category.length < 2) return { error: "Enter a category, such as private school or senior living." };
  if (website) {
    try {
      const url = new URL(website);
      if (!url.hostname.includes(".")) return { error: "Enter a valid website, or leave it blank." };
    } catch {
      return { error: "Enter a valid website, or leave it blank." };
    }
  }
  return { input: { name, city, category, website } };
}
