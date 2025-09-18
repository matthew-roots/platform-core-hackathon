import type { VariableResponseDto } from "./variable-response.dto";

/**
 * Response DTO for variable version retrieval
 * Extends VariableResponseDto with cleartext value field
 */
export interface VariableVersionResponseDto extends VariableResponseDto {
    value: string; // Cleartext decrypted value
}