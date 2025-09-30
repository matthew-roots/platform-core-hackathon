/**
 * LangSmith Tracing Configuration
 * Enables observability for LangGraph workflows
 */

import { Client } from "langsmith";
import { traceable } from "langsmith/traceable";
import { wrapOpenAI } from "langsmith/wrappers";
import log from "encore.dev/log";

// Initialize LangSmith client with environment variables
let langsmithClient: Client | null = null;

/**
 * Initialize LangSmith tracing
 * This should be called once at service startup
 */
export function initializeLangSmithTracing(): void {
  try {
    // Check if tracing is enabled
    const tracingEnabled = process.env.LANGSMITH_TRACING === "true" || 
                          process.env.LANGCHAIN_TRACING_V2 === "true";
    
    if (!tracingEnabled) {
      log.info("LangSmith tracing is disabled (LANGSMITH_TRACING not set to 'true')");
      return;
    }

    // Check for API key
    const apiKey = process.env.LANGSMITH_API_KEY || process.env.LANGCHAIN_API_KEY;
    if (!apiKey) {
      log.warn("LangSmith API key not found, tracing will be disabled");
      return;
    }

    // Initialize the LangSmith client
    langsmithClient = new Client({
      apiUrl: process.env.LANGSMITH_ENDPOINT || "https://api.smith.langchain.com",
      apiKey: apiKey,
    });

    // Set the project name
    const projectName = process.env.LANGSMITH_PROJECT || process.env.LANGCHAIN_PROJECT || "default";
    
    // Enable callbacks in background for better performance
    if (process.env.LANGCHAIN_CALLBACKS_BACKGROUND !== "false") {
      process.env.LANGCHAIN_CALLBACKS_BACKGROUND = "true";
    }

    log.info("✅ LangSmith tracing initialized", {
      endpoint: process.env.LANGSMITH_ENDPOINT || "https://api.smith.langchain.com",
      project: projectName,
      tracingEnabled: true,
      backgroundCallbacks: process.env.LANGCHAIN_CALLBACKS_BACKGROUND === "true"
    });

  } catch (error) {
    log.error("Failed to initialize LangSmith tracing", {
      error: error instanceof Error ? error.message : String(error)
    });
  }
}

/**
 * Get the LangSmith client instance
 */
export function getLangSmithClient(): Client | null {
  return langsmithClient;
}

/**
 * Check if tracing is enabled
 */
export function isTracingEnabled(): boolean {
  return langsmithClient !== null && 
         (process.env.LANGSMITH_TRACING === "true" || 
          process.env.LANGCHAIN_TRACING_V2 === "true");
}

/**
 * Create a traceable wrapper for functions
 * This decorator enables tracing for custom functions
 */
export function makeTraceable<T extends (...args: any[]) => any>(
  fn: T,
  options?: {
    name?: string;
    metadata?: Record<string, any>;
    run_type?: "tool" | "chain" | "agent" | "prompt" | "llm" | "retriever" | "parser";
    tags?: string[];
  }
): T {
  if (!isTracingEnabled()) {
    return fn;
  }

  return traceable(fn, {
    name: options?.name || fn.name || "anonymous",
    run_type: options?.run_type || "chain",
    metadata: options?.metadata,
    tags: options?.tags,
  }) as T;
}

/**
 * Wrap an OpenAI client for automatic tracing
 */
export { wrapOpenAI };

/**
 * Export traceable decorator for direct use
 */
export { traceable };

/**
 * Create a traced configuration for LangGraph
 * This adds tracing metadata to the RunnableConfig
 */
export function createTracedConfig(metadata?: Record<string, any>): Record<string, any> {
  if (!isTracingEnabled()) {
    return {};
  }

  return {
    callbacks: [],
    metadata: {
      ...metadata,
      langsmith_enabled: true,
      langsmith_project: process.env.LANGSMITH_PROJECT || "default",
    },
    tags: ["langgraph", "intelligence-service"],
  };
}