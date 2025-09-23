import { APIError } from "encore.dev/api";
import { AzureTableStorageClient } from "./azure-table-client.utils";
import { IdGenerator } from "./id-generator.utils";

/**
 * Validation utilities for the secrets service
 *
 * Provides validation functions for environment IDs, variable keys,
 * and other input validation requirements.
 */

/**
 * Validate environment ID format and existence
 */
export async function validateEnvironmentId(
  organizationId: string,
  environmentId: string,
  tableClient: AzureTableStorageClient,
): Promise<void> {
  // 1. Validate UUID v7 format
  if (!IdGenerator.isValidUUIDv7(environmentId)) {
    throw APIError.invalidArgument(
      "Invalid environmentId format. Must be a valid UUID v7.",
    );
  }

  // 2. Validate environment exists
  const environment = await tableClient.getEnvironment(
    organizationId,
    environmentId,
  );
  if (!environment) {
    throw APIError.notFound(`Environment ${environmentId} not found.`);
  }
}

/**
 * Validate that a key is a valid identifier in both Python and TypeScript
 */
export function validateVariableKey(key: string): void {
  if (!key || typeof key !== "string") {
    throw APIError.invalidArgument(
      "Variable key is required and must be a string",
    );
  }

  // Check if key is a valid identifier for both Python and TypeScript
  // Valid identifier: starts with letter or underscore, followed by letters, digits, or underscores
  const identifierRegex = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

  if (!identifierRegex.test(key)) {
    throw APIError.invalidArgument(
      "Variable key must be a valid identifier (start with letter or underscore, followed by letters, digits, or underscores only)",
    );
  }

  // Check against Python reserved keywords
  const pythonKeywords = [
    "False",
    "None",
    "True",
    "and",
    "as",
    "assert",
    "async",
    "await",
    "break",
    "class",
    "continue",
    "def",
    "del",
    "elif",
    "else",
    "except",
    "finally",
    "for",
    "from",
    "global",
    "if",
    "import",
    "in",
    "is",
    "lambda",
    "nonlocal",
    "not",
    "or",
    "pass",
    "raise",
    "return",
    "try",
    "while",
    "with",
    "yield",
  ];

  // Check against TypeScript/JavaScript reserved keywords
  const tsKeywords = [
    "abstract",
    "any",
    "as",
    "asserts",
    "bigint",
    "boolean",
    "break",
    "case",
    "catch",
    "class",
    "const",
    "constructor",
    "continue",
    "debugger",
    "declare",
    "default",
    "delete",
    "do",
    "else",
    "enum",
    "export",
    "extends",
    "false",
    "finally",
    "for",
    "from",
    "function",
    "get",
    "if",
    "implements",
    "import",
    "in",
    "infer",
    "instanceof",
    "interface",
    "is",
    "keyof",
    "let",
    "module",
    "namespace",
    "never",
    "new",
    "null",
    "number",
    "object",
    "of",
    "package",
    "private",
    "protected",
    "public",
    "readonly",
    "require",
    "return",
    "set",
    "static",
    "string",
    "super",
    "switch",
    "symbol",
    "this",
    "throw",
    "true",
    "try",
    "type",
    "typeof",
    "undefined",
    "unique",
    "unknown",
    "var",
    "void",
    "while",
    "with",
    "yield",
  ];

  if (pythonKeywords.includes(key) || tsKeywords.includes(key)) {
    throw APIError.invalidArgument(
      `Variable key '${key}' is a reserved keyword in Python or TypeScript and cannot be used`,
    );
  }
}

/**
 * Validate ID fields (workspaceId, projectId, flowId) format
 */
export function validateIdField(id: string, fieldName: string): void {
  if (!id || typeof id !== "string") {
    throw APIError.invalidArgument(
      `${fieldName} is required and must be a string`,
    );
  }

  // Allow alphanumeric characters, space, dash, and underscore
  const idRegex = /^[a-zA-Z0-9 _-]+$/;

  if (!idRegex.test(id)) {
    throw APIError.invalidArgument(
      `${fieldName} must contain only alphanumeric characters, spaces, dashes, and underscores`,
    );
  }
}
