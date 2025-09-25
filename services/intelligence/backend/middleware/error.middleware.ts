/**
 * Error Handling Middleware for Intelligence Service
 * Provides standardized error responses and logging
 */

import { APIError } from "encore.dev/api";
import log from "encore.dev/log";
import { ErrorResponseDto } from "../dto";

export function handleError(error: unknown, context?: Record<string, any>): never {
  const timestamp = new Date().toISOString();

  // If it's already an APIError, just re-throw it with logging
  if (error instanceof APIError) {
    log.error("API error occurred", {
      error: error.message,
      code: error.code,
      details: error.details,
      context,
      timestamp,
    });
    throw error;
  }

  // Handle common error types
  if (error instanceof Error) {
    const errorMessage = error.message;

    // Network/connection errors
    if (errorMessage.includes("ECONNREFUSED") || errorMessage.includes("ENOTFOUND")) {
      log.error("Service unavailable", { error: errorMessage, context, timestamp });
      throw APIError.unavailable("External service temporarily unavailable");
    }

    // Timeout errors
    if (errorMessage.includes("timeout") || errorMessage.includes("ETIMEDOUT")) {
      log.error("Request timeout", { error: errorMessage, context, timestamp });
      throw APIError.deadlineExceeded("Request timeout");
    }

    // Memory/resource errors
    if (errorMessage.includes("memory") || errorMessage.includes("ENOMEM")) {
      log.error("Resource exhausted", { error: errorMessage, context, timestamp });
      throw APIError.resourceExhausted("System resources exhausted");
    }

    // Permission/access errors
    if (errorMessage.includes("permission") || errorMessage.includes("access")) {
      log.error("Permission error", { error: errorMessage, context, timestamp });
      throw APIError.permissionDenied("Access denied");
    }

    // Validation errors
    if (errorMessage.includes("validation") || errorMessage.includes("invalid")) {
      log.error("Validation error", { error: errorMessage, context, timestamp });
      throw APIError.invalidArgument(errorMessage);
    }

    // Rate limiting
    if (errorMessage.includes("rate limit") || errorMessage.includes("throttle")) {
      log.error("Rate limit exceeded", { error: errorMessage, context, timestamp });
      throw APIError.resourceExhausted("Rate limit exceeded");
    }

    // Generic error
    log.error("Unexpected error", {
      error: errorMessage,
      stack: error.stack,
      context,
      timestamp
    });
    throw APIError.internal("An unexpected error occurred");
  }

  // Unknown error type
  log.error("Unknown error type", {
    error: String(error),
    type: typeof error,
    context,
    timestamp
  });
  throw APIError.internal("An unknown error occurred");
}

export function createErrorResponse(error: APIError): ErrorResponseDto {
  return {
    error: error.code,
    message: error.message,
    code: error.code,
    details: error.details,
    timestamp: new Date().toISOString(),
  };
}

export function validateRequired<T>(value: T | undefined | null, fieldName: string): T {
  if (value === undefined || value === null) {
    throw APIError.invalidArgument(`${fieldName} is required`);
  }
  return value;
}

export function validateString(value: unknown, fieldName: string, minLength = 1): string {
  if (typeof value !== "string") {
    throw APIError.invalidArgument(`${fieldName} must be a string`);
  }

  if (value.length < minLength) {
    throw APIError.invalidArgument(`${fieldName} must be at least ${minLength} characters`);
  }

  return value;
}

export function validateObject(value: unknown, fieldName: string): Record<string, any> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw APIError.invalidArgument(`${fieldName} must be an object`);
  }

  return value as Record<string, any>;
}

export function validateArray(value: unknown, fieldName: string): any[] {
  if (!Array.isArray(value)) {
    throw APIError.invalidArgument(`${fieldName} must be an array`);
  }

  return value;
}

export function validateSessionId(sessionId: string): string {
  const sessionIdPattern = /^[a-zA-Z0-9_-]+$/;

  if (!sessionIdPattern.test(sessionId)) {
    throw APIError.invalidArgument("Invalid session ID format");
  }

  if (sessionId.length < 1 || sessionId.length > 100) {
    throw APIError.invalidArgument("Session ID must be between 1 and 100 characters");
  }

  return sessionId;
}

export function validateTenantId(tenantId: string): string {
  const tenantIdPattern = /^[a-zA-Z0-9_-]+$/;

  if (!tenantIdPattern.test(tenantId)) {
    throw APIError.invalidArgument("Invalid tenant ID format");
  }

  if (tenantId.length < 1 || tenantId.length > 50) {
    throw APIError.invalidArgument("Tenant ID must be between 1 and 50 characters");
  }

  return tenantId;
}

export function validateOrganizationId(organizationId: string): string {
  const organizationIdPattern = /^[a-zA-Z0-9_-]+$/;

  if (!organizationIdPattern.test(organizationId)) {
    throw APIError.invalidArgument("Invalid organization ID format");
  }

  if (organizationId.length < 1 || organizationId.length > 50) {
    throw APIError.invalidArgument("Organization ID must be between 1 and 50 characters");
  }

  return organizationId;
}

export function validateUserId(userId: string): string {
  const userIdPattern = /^[a-zA-Z0-9_-]+$/;

  if (!userIdPattern.test(userId)) {
    throw APIError.invalidArgument("Invalid user ID format");
  }

  if (userId.length < 1 || userId.length > 50) {
    throw APIError.invalidArgument("User ID must be between 1 and 50 characters");
  }

  return userId;
}

export function sanitizeInput(input: string, maxLength = 10000): string {
  if (typeof input !== "string") {
    throw APIError.invalidArgument("Input must be a string");
  }

  // Remove potentially dangerous characters
  const sanitized = input
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "") // Remove control characters
    .trim();

  if (sanitized.length > maxLength) {
    throw APIError.invalidArgument(`Input too long. Maximum ${maxLength} characters allowed`);
  }

  return sanitized;
}

export function isValidResponseType(responseType: string): boolean {
  const validTypes = [
    "conversational",
    "analytical",
    "workflow_specification",
    "recommendation",
    "summary",
    "error",
  ];

  return validTypes.includes(responseType);
}

export function isValidAnalysisType(analysisType: string): boolean {
  const validTypes = [
    "intent",
    "entity",
    "sentiment",
    "workflow",
    "analytics",
    "general",
  ];

  return validTypes.includes(analysisType);
}
