// Main API exports - Re-export all route modules
export {
  createEnvironment,
  listEnvironments,
} from "./routes/environment.routes";

export {
  upsertVariable,
  listVariables,
  resolveVariables,
} from "./routes/variable.routes";

export {
  healthCheck,
} from "./routes/health.routes";