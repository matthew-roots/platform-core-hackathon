import log from "encore.dev/log";
import { appMeta } from "encore.dev";
import type { Config } from "@roots-ai/platform-types/config";

const environment = appMeta().environment;
// const environmentName = environment.name;

log.info("[config] Loading config for environment:", environment);

export async function getConfig() {
  // const { config } = await import(`@/config/${environmentName}.ts`);
  const config: Config = {
    DECISION_TREE_GQL_URL:
      "https://api-dev.internal.rootsautomation.net/decision-tree",
  } as const;
  return config;
}
