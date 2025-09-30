// import { Service } from "encore.dev/service";
import { initializeLangSmithTracing } from "./config/tracing.config";
import log from "encore.dev/log";

// Initialize LangSmith tracing on service startup
try {
  initializeLangSmithTracing();
  log.info("Intelligence service starting with tracing configuration");
} catch (error) {
  log.error("Failed to initialize tracing during service startup", {
    error: error instanceof Error ? error.message : String(error)
  });
}

// export default new Service("intelligence");

// Export the API routes - Intelligence Service Architecture
export * from "./routes/process.routes";          // Main processing endpoint
export * from "./routes/websocket.routes";        // WebSocket endpoint for browser clients
export * from "./routes/analysis.routes";         // Intent analysis
export * from "./routes/recommendation.routes";   // Workflow recommendations
export * from "./routes/synthesis.routes";        // Multi-modal response synthesis
export * from "./routes/session.routes";          // Session management
export * from "./routes/workflow-refinement.routes"; // Workflow refinement and streaming
export * from "./routes/health.routes";           // Health checks
export * from "./routes/metrics.routes";          // Metrics and monitoring
