import { json, readJson } from "./lib/visibility.mjs";

export default async (req) => {
  const url = new URL(req.url);
  const jobId = url.searchParams.get("jobId") || "";
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return json({ error: "Missing job" }, 400);
  const job = await readJson(`job:${jobId}`);
  if (!job) return json({ error: "Unknown job" }, 404);
  return json({
    status: job.status,
    progress: job.progress || null,
    error: job.error || null,
    code: job.code || null,
    report: job.status === "complete" ? job.report : null,
  });
};

export const config = {
  path: "/api/ai-visibility/status",
  method: ["GET"],
};
