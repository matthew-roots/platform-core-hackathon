import { ApiKey } from "@/Auth/models";
import { ApiKeyWithPermissionsResponseDto } from "@/Auth/api-key/dto/api-key-with-permissions-response.dto";

export interface ApiKeyWithHashAndPermissionsResponseDto
  extends ApiKeyWithPermissionsResponseDto {
  apiKeyHash: ApiKey["apiKeyHash"];
}
