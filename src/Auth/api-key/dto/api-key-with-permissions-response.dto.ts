import { ApiKey } from "@/Auth/models";

export interface ApiKeyResponseDto {
  id: ApiKey["id"];
  tenantId: ApiKey["tenantId"];
  projectIds: ApiKey["projectIds"];
  apiKeyPrefix: ApiKey["apiKeyPrefix"];
  expiresAt: ApiKey["expiresAt"];
  isExpired: ApiKey["isExpired"];
}
