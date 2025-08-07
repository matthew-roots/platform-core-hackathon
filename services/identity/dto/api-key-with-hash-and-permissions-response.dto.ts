import type { ApiKey } from "@roots-ai/platform-types/api-key";
import type { ApiKeyWithPermissionsResponseDto } from "@/identity/dto/api-key-with-permissions-response.dto";

export interface ApiKeyWithHashAndPermissionsResponseDto
  extends ApiKeyWithPermissionsResponseDto {
  apiKeyHash: ApiKey["apiKeyHash"];
}
