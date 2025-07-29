import { ApiKey } from "@/services/identity/backend/models/models";
import { ApiKeyWithPermissionsResponseDto } from "@/services/identity/backend/dto/api-key-with-permissions-response.dto";

export interface ApiKeyWithHashAndPermissionsResponseDto
  extends ApiKeyWithPermissionsResponseDto {
  apiKeyHash: ApiKey["apiKeyHash"];
}
