import { engineStatus, json, killSwitchOn, numEnv } from "./lib/visibility.mjs";

export default async () => {
  const engines = engineStatus();
  return json({
    killSwitch: killSwitchOn(),
    engines,
    ready: engines.any && !killSwitchOn(),
    caps: {
      perCheckUsd: numEnv("AI_VISIBILITY_PER_CHECK_USD_CAP", 0.75),
      dailyUsd: numEnv("AI_VISIBILITY_DAILY_USD_CAP", 25),
      ipHourly: numEnv("AI_VISIBILITY_IP_HOURLY_LIMIT", 3),
    },
    requiredEnv: ["OPENAI_API_KEY", "GEMINI_API_KEY", "PERPLEXITY_API_KEY"],
    optionalEnv: [
      "OPENAI_BASE_URL",
      "GOOGLE_API_KEY",
      "GOOGLE_GEMINI_BASE_URL",
      "AI_VISIBILITY_KILL_SWITCH",
      "AI_VISIBILITY_PER_CHECK_USD_CAP",
      "AI_VISIBILITY_DAILY_USD_CAP",
      "AI_VISIBILITY_IP_HOURLY_LIMIT",
      "AI_VISIBILITY_EMAIL_DAILY_LIMIT",
      "AI_VISIBILITY_CACHE_HOURS",
      "AI_VISIBILITY_QUESTION_COUNT",
      "OPENAI_VISIBILITY_MODEL",
      "GEMINI_VISIBILITY_MODEL",
      "PERPLEXITY_VISIBILITY_MODEL",
    ],
  });
};

export const config = {
  path: "/api/ai-visibility/config",
  method: ["GET"],
};
