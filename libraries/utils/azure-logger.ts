import { setLogLevel, AzureLogger } from "@azure/logger";
import log from "encore.dev/log";
import { appMeta } from "encore.dev";

const environment = appMeta().environment;

// azure:identity:info or azure:identity:verbose or azure:core-client:warning
AzureLogger.log = (...args) => {
  const splitNamespace = args[0].split(":");
  const fields = { ...args.slice(1) };

  switch (splitNamespace[2]) {
    case "error":
      log.error(`azure:${splitNamespace[1]}`, fields);
      break;
    case "warning":
      log.warn(`azure:${splitNamespace[1]}`, fields);
      break;
    case "verbose":
      log.debug(`azure:${splitNamespace[1]}`, fields);
      break;
    case "info":
      log.info(`azure:${splitNamespace[1]}`, fields);
      break;
    default:
      // when we failed to parse the namespace, use different approach
      log.info(args[0], args.slice(1));
      break;
  }
};

if (environment.type === "development") {
  setLogLevel("verbose");
} else {
  setLogLevel("warning");
}

export { AzureLogger };
