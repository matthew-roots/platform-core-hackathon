import { ApiKey } from "@/Identity/models";
import { ApiKeyWithPermissionsResponseDto } from "@/Identity/api-key/dto/api-key-with-permissions-response.dto";

export interface ApiKeyWithHashAndPermissionsResponseDto
  extends ApiKeyWithPermissionsResponseDto {
  apiKeyHash: ApiKey["apiKeyHash"];
}
