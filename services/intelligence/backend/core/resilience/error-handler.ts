/**
 * Error Handler Node
 * 
 * Implements circuit breaker pattern, retry logic with exponential backoff,
 * graceful degradation, and error recovery strategies for the intelligence service
 */

import { RunnableConfig } from "@langchain/core/runnables";
import { BaseMessage, AIMessage } from "@langchain/core/messages";
import log from "encore.dev/log";
import { EnhancedState as ConversationState } from "../state/enhanced-state";

/**
 * Error types that can be handled
 */
export enum ErrorType {
  LLM_ERROR = "llm_error",
  NETWORK_ERROR = "network_error",
  VALIDATION_ERROR = "validation_error",
  TIMEOUT_ERROR = "timeout_error",
  RATE_LIMIT_ERROR = "rate_limit_error",
  UNKNOWN_ERROR = "unknown_error",
}

/**
 * Error severity levels
 */
export enum ErrorSeverity {
  LOW = "low",
  MEDIUM = "medium",
  HIGH = "high",
  CRITICAL = "critical",
}

/**
 * Circuit breaker states
 */
export enum CircuitState {
  CLOSED = "closed",    // Normal operation
  OPEN = "open",        // Failures exceeded threshold, rejecting requests
  HALF_OPEN = "half_open", // Testing if service recovered
}

/**
 * Error context information
 */
export interface ErrorContext {
  errorType: ErrorType;
  severity: ErrorSeverity;
  message: string;
  stack?: string;
  agent?: string;
  timestamp: string;
  attemptNumber: number;
  maxAttempts: number;
}

/**
 * Recovery strategy
 */
export interface RecoveryStrategy {
  type: "retry" | "fallback" | "skip" | "abort";
  description: string;
  config?: Record<string, any>;
}

/**
 * Circuit breaker configuration
 */
export interface CircuitBreakerConfig {
  failureThreshold: number;
  resetTimeout: number; // milliseconds
  halfOpenRequests: number;
}

/**
 * Retry configuration
 */
export interface RetryConfig {
  maxAttempts: number;
  initialDelay: number; // milliseconds
  maxDelay: number; // milliseconds
  backoffMultiplier: number;
  retryableErrors: ErrorType[];
}

/**
 * Error handler result
 */
export interface ErrorHandlerResult {
  handled: boolean;
  recovered: boolean;
  strategy: RecoveryStrategy;
  newState?: Partial<ConversationState>;
  fallbackResponse?: string;
  nextAction?: string;
}

/**
 * Circuit breaker implementation
 */
class CircuitBreaker {
  private state: CircuitState = CircuitState.CLOSED;
  private failureCount: number = 0;
  private lastFailureTime?: number;
  private successCount: number = 0;
  private readonly config: CircuitBreakerConfig;
  
  constructor(config: CircuitBreakerConfig) {
    this.config = config;
  }
  
  async execute<T>(
    operation: () => Promise<T>,
    fallback?: () => Promise<T>
  ): Promise<T> {
    // Check circuit state
    if (this.state === CircuitState.OPEN) {
      if (this.shouldAttemptReset()) {
        this.state = CircuitState.HALF_OPEN;
        log.info("Circuit breaker entering half-open state");
      } else {
        log.warn("Circuit breaker is open, rejecting request");
        if (fallback) {
          return fallback();
        }
        throw new Error("Circuit breaker is open");
      }
    }
    
    try {
      const result = await operation();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }
  
  private onSuccess() {
    this.failureCount = 0;
    
    if (this.state === CircuitState.HALF_OPEN) {
      this.successCount++;
      if (this.successCount >= this.config.halfOpenRequests) {
        this.state = CircuitState.CLOSED;
        this.successCount = 0;
        log.info("Circuit breaker closed after successful recovery");
      }
    }
  }
  
  private onFailure() {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    this.successCount = 0;
    
    if (this.failureCount >= this.config.failureThreshold) {
      this.state = CircuitState.OPEN;
      log.error("Circuit breaker opened after exceeding failure threshold", {
        failureCount: this.failureCount,
        threshold: this.config.failureThreshold,
      });
    }
  }
  
  private shouldAttemptReset(): boolean {
    if (!this.lastFailureTime) {
      return true;
    }
    
    const timeSinceLastFailure = Date.now() - this.lastFailureTime;
    return timeSinceLastFailure >= this.config.resetTimeout;
  }
  
  getState(): CircuitState {
    return this.state;
  }
  
  reset() {
    this.state = CircuitState.CLOSED;
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = undefined;
  }
}

/**
 * Retry mechanism with exponential backoff
 */
class RetryHandler {
  private readonly config: RetryConfig;
  
  constructor(config: RetryConfig) {
    this.config = config;
  }
  
  async executeWithRetry<T>(
    operation: () => Promise<T>,
    errorContext: Omit<ErrorContext, "attemptNumber" | "maxAttempts">
  ): Promise<T> {
    let lastError: Error | undefined;
    
    for (let attempt = 1; attempt <= this.config.maxAttempts; attempt++) {
      try {
        log.debug("Executing operation with retry", {
          attempt,
          maxAttempts: this.config.maxAttempts,
        });
        
        return await operation();
      } catch (error) {
        lastError = error as Error;
        
        const errorType = this.classifyError(error);
        
        // Check if error is retryable
        if (!this.config.retryableErrors.includes(errorType)) {
          log.warn("Error is not retryable", { errorType });
          throw error;
        }
        
        // Check if we've exhausted retries
        if (attempt === this.config.maxAttempts) {
          log.error("Max retry attempts exhausted", {
            attempts: attempt,
            error: lastError.message,
          });
          throw error;
        }
        
        // Calculate delay with exponential backoff
        const delay = this.calculateDelay(attempt);
        
        log.info("Retrying after delay", {
          attempt,
          delay,
          error: lastError.message,
        });
        
        await this.sleep(delay);
      }
    }
    
    throw lastError || new Error("Retry failed");
  }
  
  private calculateDelay(attempt: number): number {
    const exponentialDelay = this.config.initialDelay * Math.pow(this.config.backoffMultiplier, attempt - 1);
    const jitteredDelay = exponentialDelay * (0.5 + Math.random() * 0.5); // Add jitter
    return Math.min(jitteredDelay, this.config.maxDelay);
  }
  
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
  
  private classifyError(error: any): ErrorType {
    const message = error?.message?.toLowerCase() || "";
    
    if (message.includes("rate limit") || message.includes("429")) {
      return ErrorType.RATE_LIMIT_ERROR;
    }
    if (message.includes("timeout")) {
      return ErrorType.TIMEOUT_ERROR;
    }
    if (message.includes("network") || message.includes("fetch")) {
      return ErrorType.NETWORK_ERROR;
    }
    if (message.includes("validation") || message.includes("invalid")) {
      return ErrorType.VALIDATION_ERROR;
    }
    if (message.includes("llm") || message.includes("model") || message.includes("api")) {
      return ErrorType.LLM_ERROR;
    }
    
    return ErrorType.UNKNOWN_ERROR;
  }
}

/**
 * Error Handler class
 */
export class ErrorHandler {
  private circuitBreakers: Map<string, CircuitBreaker> = new Map();
  private retryHandler: RetryHandler;
  
  constructor() {
    this.retryHandler = new RetryHandler({
      maxAttempts: 3,
      initialDelay: 1000,
      maxDelay: 10000,
      backoffMultiplier: 2,
      retryableErrors: [
        ErrorType.NETWORK_ERROR,
        ErrorType.TIMEOUT_ERROR,
        ErrorType.RATE_LIMIT_ERROR,
      ],
    });
  }
  
  /**
   * Get or create circuit breaker for an agent
   */
  private getCircuitBreaker(agent: string): CircuitBreaker {
    if (!this.circuitBreakers.has(agent)) {
      this.circuitBreakers.set(agent, new CircuitBreaker({
        failureThreshold: 5,
        resetTimeout: 60000, // 1 minute
        halfOpenRequests: 3,
      }));
    }
    
    return this.circuitBreakers.get(agent)!;
  }
  
  /**
   * Handle error with appropriate strategy
   */
  async handleError(
    error: Error,
    state: ConversationState,
    context?: { agent?: string; operation?: string }
  ): Promise<ErrorHandlerResult> {
    const errorContext = this.buildErrorContext(error, context);
    
    log.error("Handling error", {
      errorType: errorContext.errorType,
      severity: errorContext.severity,
      agent: errorContext.agent,
      message: errorContext.message,
    });
    
    // Determine recovery strategy
    const strategy = this.determineRecoveryStrategy(errorContext, state);
    
    // Execute recovery strategy
    const result = await this.executeRecoveryStrategy(strategy, errorContext, state);
    
    // Update error metrics
    this.updateErrorMetrics(errorContext, result);
    
    return result;
  }
  
  /**
   * Build error context from error and additional context
   */
  private buildErrorContext(
    error: Error,
    context?: { agent?: string; operation?: string }
  ): ErrorContext {
    const errorType = this.classifyError(error);
    const severity = this.determineSeverity(errorType);
    
    return {
      errorType,
      severity,
      message: error.message,
      stack: error.stack,
      agent: context?.agent,
      timestamp: new Date().toISOString(),
      attemptNumber: 1,
      maxAttempts: 3,
    };
  }
  
  /**
   * Classify error type
   */
  private classifyError(error: Error): ErrorType {
    const message = error.message.toLowerCase();
    
    if (message.includes("rate limit") || message.includes("429")) {
      return ErrorType.RATE_LIMIT_ERROR;
    }
    if (message.includes("timeout")) {
      return ErrorType.TIMEOUT_ERROR;
    }
    if (message.includes("network") || message.includes("fetch")) {
      return ErrorType.NETWORK_ERROR;
    }
    if (message.includes("validation") || message.includes("invalid")) {
      return ErrorType.VALIDATION_ERROR;
    }
    if (message.includes("llm") || message.includes("model") || message.includes("api")) {
      return ErrorType.LLM_ERROR;
    }
    
    return ErrorType.UNKNOWN_ERROR;
  }
  
  /**
   * Determine error severity
   */
  private determineSeverity(errorType: ErrorType): ErrorSeverity {
    switch (errorType) {
      case ErrorType.VALIDATION_ERROR:
        return ErrorSeverity.LOW;
      case ErrorType.RATE_LIMIT_ERROR:
      case ErrorType.TIMEOUT_ERROR:
        return ErrorSeverity.MEDIUM;
      case ErrorType.NETWORK_ERROR:
      case ErrorType.LLM_ERROR:
        return ErrorSeverity.HIGH;
      case ErrorType.UNKNOWN_ERROR:
      default:
        return ErrorSeverity.CRITICAL;
    }
  }
  
  /**
   * Determine recovery strategy based on error context
   */
  private determineRecoveryStrategy(
    errorContext: ErrorContext,
    state: ConversationState
  ): RecoveryStrategy {
    // Check if we've exceeded error threshold
    if (state.errorCount >= 5) {
      return {
        type: "abort",
        description: "Too many errors, aborting operation",
      };
    }
    
    // Strategy based on error type
    switch (errorContext.errorType) {
      case ErrorType.RATE_LIMIT_ERROR:
        return {
          type: "retry",
          description: "Rate limited, will retry with backoff",
          config: { delay: 5000 },
        };
      
      case ErrorType.TIMEOUT_ERROR:
      case ErrorType.NETWORK_ERROR:
        return {
          type: "retry",
          description: "Transient error, will retry",
          config: { maxAttempts: 3 },
        };
      
      case ErrorType.VALIDATION_ERROR:
        return {
          type: "fallback",
          description: "Validation failed, using fallback response",
        };
      
      case ErrorType.LLM_ERROR:
        if (errorContext.agent) {
          return {
            type: "skip",
            description: `Skipping ${errorContext.agent} agent due to LLM error`,
          };
        }
        return {
          type: "fallback",
          description: "LLM error, using fallback response",
        };
      
      default:
        return {
          type: "abort",
          description: "Unknown error, aborting operation",
        };
    }
  }
  
  /**
   * Execute recovery strategy
   */
  private async executeRecoveryStrategy(
    strategy: RecoveryStrategy,
    errorContext: ErrorContext,
    state: ConversationState
  ): Promise<ErrorHandlerResult> {
    switch (strategy.type) {
      case "retry":
        return this.executeRetryStrategy(errorContext, state, strategy.config);
      
      case "fallback":
        return this.executeFallbackStrategy(errorContext, state);
      
      case "skip":
        return this.executeSkipStrategy(errorContext, state);
      
      case "abort":
      default:
        return this.executeAbortStrategy(errorContext, state);
    }
  }
  
  /**
   * Execute retry strategy
   */
  private async executeRetryStrategy(
    errorContext: ErrorContext,
    state: ConversationState,
    config?: Record<string, any>
  ): Promise<ErrorHandlerResult> {
    // For now, we'll return a result indicating retry should be attempted
    // In practice, this would coordinate with the calling code
    return {
      handled: true,
      recovered: false,
      strategy: {
        type: "retry",
        description: "Retry with exponential backoff",
        config,
      },
      newState: {
        retryCount: state.retryCount + 1,
        lastError: errorContext.message,
      },
      nextAction: "retry",
    };
  }
  
  /**
   * Execute fallback strategy
   */
  private async executeFallbackStrategy(
    errorContext: ErrorContext,
    state: ConversationState
  ): Promise<ErrorHandlerResult> {
    const fallbackResponse = this.generateFallbackResponse(errorContext, state);
    
    return {
      handled: true,
      recovered: true,
      strategy: {
        type: "fallback",
        description: "Using fallback response",
      },
      newState: {
        messages: [...state.messages, new AIMessage(fallbackResponse)],
        errorCount: state.errorCount + 1,
        lastError: errorContext.message,
      },
      fallbackResponse,
      nextAction: "continue",
    };
  }
  
  /**
   * Execute skip strategy
   */
  private async executeSkipStrategy(
    errorContext: ErrorContext,
    state: ConversationState
  ): Promise<ErrorHandlerResult> {
    return {
      handled: true,
      recovered: true,
      strategy: {
        type: "skip",
        description: `Skipping ${errorContext.agent || "operation"}`,
      },
      newState: {
        errorCount: state.errorCount + 1,
        lastError: errorContext.message,
      },
      nextAction: "skip",
    };
  }
  
  /**
   * Execute abort strategy
   */
  private async executeAbortStrategy(
    errorContext: ErrorContext,
    state: ConversationState
  ): Promise<ErrorHandlerResult> {
    const abortMessage = `❌ Operation aborted due to critical error: ${errorContext.message}\n\nPlease try again or contact support if the issue persists.`;
    
    return {
      handled: true,
      recovered: false,
      strategy: {
        type: "abort",
        description: "Operation aborted",
      },
      newState: {
        messages: [...state.messages, new AIMessage(abortMessage)],
        errorCount: state.errorCount + 1,
        lastError: errorContext.message,
        finalResponse: abortMessage,
      },
      nextAction: "abort",
    };
  }
  
  /**
   * Generate fallback response
   */
  private generateFallbackResponse(
    errorContext: ErrorContext,
    state: ConversationState
  ): string {
    let response = "I encountered an issue while processing your request.\n\n";
    
    switch (errorContext.errorType) {
      case ErrorType.RATE_LIMIT_ERROR:
        response += "⏳ We're experiencing high demand. Please wait a moment and try again.";
        break;
      
      case ErrorType.TIMEOUT_ERROR:
        response += "⏱️ The operation took longer than expected. I'll continue processing in the background.";
        break;
      
      case ErrorType.NETWORK_ERROR:
        response += "🌐 There was a network connectivity issue. Please check your connection and try again.";
        break;
      
      case ErrorType.VALIDATION_ERROR:
        response += "⚠️ The workflow specification has validation issues. Please review the requirements and try again.";
        break;
      
      case ErrorType.LLM_ERROR:
        response += "🤖 I'm having trouble processing your request. Let me try a simpler approach...";
        break;
      
      default:
        response += "An unexpected error occurred. Our team has been notified and is working on a fix.";
    }
    
    // Add helpful suggestions
    response += "\n\n**What you can do:**\n";
    response += "• Try simplifying your request\n";
    response += "• Check if all required information is provided\n";
    response += "• Wait a moment and try again\n";
    
    if (state.workflowDrafts.length > 0) {
      response += "\n\nYour workflow drafts are saved and you can continue from where you left off.";
    }
    
    return response;
  }
  
  /**
   * Update error metrics
   */
  private updateErrorMetrics(
    errorContext: ErrorContext,
    result: ErrorHandlerResult
  ) {
    log.info("Error handling completed", {
      errorType: errorContext.errorType,
      severity: errorContext.severity,
      handled: result.handled,
      recovered: result.recovered,
      strategy: result.strategy.type,
    });
  }
  
  /**
   * Reset circuit breaker for an agent
   */
  resetCircuitBreaker(agent: string) {
    const breaker = this.circuitBreakers.get(agent);
    if (breaker) {
      breaker.reset();
      log.info("Circuit breaker reset", { agent });
    }
  }
  
  /**
   * Get circuit breaker state
   */
  getCircuitBreakerState(agent: string): CircuitState | undefined {
    const breaker = this.circuitBreakers.get(agent);
    return breaker?.getState();
  }
}

/**
 * Error Handler Node for LangGraph integration
 * 
 * This function wraps the ErrorHandler class for use as a LangGraph node
 */
export async function errorHandlerNode(
  state: ConversationState,
  config?: RunnableConfig
): Promise<Partial<ConversationState>> {
  const errorHandler = new ErrorHandler();
  
  // Check if there's an error to handle
  if (!state.lastError) {
    return {};
  }
  
  // Create error from last error message
  const error = new Error(state.lastError);
  
  // Determine which agent had the error
  const lastAgent = state.activeAgents[state.activeAgents.length - 1];
  
  // Handle the error
  const result = await errorHandler.handleError(error, state, {
    agent: lastAgent,
  });
  
  // Return state updates
  return result.newState || {};
}

// Export singleton instance for global use
export const globalErrorHandler = new ErrorHandler();