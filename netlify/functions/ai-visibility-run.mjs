import { json, killSwitchOn, readJson, runVisibilityCheck, writeCache, writeJson } from "./lib/visibility.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid job" }, 400);
  }
  const jobId = String(body?.jobId || "");
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return json({ error: "Invalid job" }, 400);

  const job = await readJson(`job:${jobId}`);
  if (!job) return json({ error: "Unknown job" }, 404);
  if (job.status === "complete" || job.status === "running") {
    return json({ ok: true, status: job.status });
  }
  if (killSwitchOn()) {
    job.status = "error";
    job.error = "Instant AI visibility checks are paused.";
    await writeJson(`job:${jobId}`, job);
    return json({ ok: false }, 503);
  }

  job.status = "running";
  job.startedAt = new Date().toISOString();
  await writeJson(`job:${jobId}`, job);

  try {
    const report = await runVisibilityCheck(job.input, async (progress) => {
      const current = (await readJson(`job:${jobId}`)) || job;
      current.status = "running";
      current.progress = progress;
      await writeJson(`job:${jobId}`, current);
    });
    await writeCache(job.input, report);
    const done = (await readJson(`job:${jobId}`)) || job;
    done.status = "complete";
    done.report = report;
    done.finishedAt = new Date().toISOString();
    await writeJson(`job:${jobId}`, done);
  } catch (error) {
    const failed = (await readJson(`job:${jobId}`)) || job;
    failed.status = "error";
    failed.code = error.code || "CHECK_FAILED";
    failed.error = failed.code === "UNAVAILABLE" || failed.code === "KILL_SWITCH"
      ? ""
      : "The check could not be completed. Request a full audit instead.";
    await writeJson(`job:${jobId}`, failed);
  }

  return json({ ok: true });
};

export const config = {
  background: true,
};
