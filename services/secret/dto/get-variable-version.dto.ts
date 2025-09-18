/**
 * Request DTO for getting a specific variable version
 * Contains path parameters for the API endpoint
 */
export interface GetVariableVersionRequestDto {
    environmentId: string; // Path parameter - environment identifier
    varId: string; // Path parameter - variable identifier (UUID)
    version: number; // Path parameter - version number
}