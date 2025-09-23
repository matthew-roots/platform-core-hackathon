/**
 * Domain-specific error types for the work item service
 * These errors are framework-agnostic and represent business rule violations
 */

/**
 * Base error class for all domain errors
 */
export abstract class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Thrown when an item is not found
 */
export class ItemNotFoundError extends DomainError {
  constructor(
    public readonly itemId: string,
    public readonly organizationId?: string,
  ) {
    super(
      `Item with ID ${itemId} not found${organizationId ? ` in organization ${organizationId}` : ""}`,
    );
  }
}

/**
 * Thrown when an item already exists (duplicate key)
 */
export class ItemAlreadyExistsError extends DomainError {
  constructor(
    public readonly itemId: string,
    public readonly field?: string,
  ) {
    super(`Item with ${field || "ID"} ${itemId} already exists`);
  }
}

/**
 * Thrown when there's a concurrency conflict (e.g., item was modified by another process)
 */
export class ConcurrencyError extends DomainError {
  constructor(
    public readonly itemId: string,
    public readonly operation: string,
  ) {
    super(`Concurrency conflict on item ${itemId} during ${operation}`);
  }
}

/**
 * Thrown when a business rule is violated
 */
export class BusinessRuleViolationError extends DomainError {
  constructor(
    public readonly rule: string,
    public readonly details?: string,
  ) {
    super(`Business rule violation: ${rule}${details ? ` - ${details}` : ""}`);
  }
}

/**
 * Thrown when input validation fails
 */
export class ValidationError extends DomainError {
  constructor(
    public readonly field: string,
    public readonly constraint: string,
    public readonly value?: any,
  ) {
    super(`Validation failed for field '${field}': ${constraint}`);
  }
}

/**
 * Thrown when an item is locked and cannot be modified
 */
export class ItemLockedError extends DomainError {
  constructor(
    public readonly itemId: string,
    public readonly lockedBy: string,
  ) {
    super(`Item ${itemId} is locked by ${lockedBy}`);
  }
}

/**
 * Thrown when tag operation fails
 */
export class TagOperationError extends DomainError {
  constructor(
    public readonly operation: string,
    public readonly tagName: string,
    public readonly reason: string,
  ) {
    super(
      `Tag operation '${operation}' failed for tag '${tagName}': ${reason}`,
    );
  }
}

/**
 * Thrown when repository operation fails
 */
export class RepositoryError extends DomainError {
  constructor(
    public readonly operation: string,
    public readonly cause?: Error,
  ) {
    super(
      `Repository operation '${operation}' failed: ${cause?.message || "Unknown error"}`,
    );
  }
}
