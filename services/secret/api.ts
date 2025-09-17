// Main API exports - Re-export all route modules
export {
  createEnvironment,
  listEnvironments,
  getEnvironment,
  updateEnvironment,
  deleteEnvironment,
} from "./routes/environment.routes";

export {
  upsertVariable,
  listVariables,
  resolveVariables,
  getVariableVersion,
} from "./routes/variable.routes";
