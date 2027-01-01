import { engineStatus, json, killSwitchOn, numEnv, scoreReady } from "./lib/visibility.mjs";

export default async () => {
  const engines = engineStatus();
  return json({
    killSwitch: killSwitchOn(),
    engines: {
      chatgpt: engines.chatgpt,
      gemini: engines.gemini,
      perplexity: engines.perplexity,
    },
    checkedEngines: engines.checked,
    ready: scoreReady(),
    gateway: engines.gateway,
    caps: {
      perCheckUsd: numEnv("AI_VISIBILITY_PER_CHECK_USD_CAP", 0.75),
      dailyUsd: numEnv("AI_VISIBILITY_DAILY_USD_CAP", 25),
      ipHourly: numEnv("AI_VISIBILITY_IP_HOURLY_LIMIT", 3),
    },
  });
};

export const config = {
  path: "/api/ai-visibility/config",
  method: ["GET"],
};
