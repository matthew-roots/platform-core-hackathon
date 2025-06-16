import { ApiKey } from "@/Identity/models";

export interface ApiKeyResponseDto {
  id: ApiKey["id"];
  tenantId: ApiKey["tenantId"];
  projectIds: ApiKey["projectIds"];
  apiKeyPrefix: ApiKey["apiKeyPrefix"];
  expiresAt: ApiKey["expiresAt"];
  isExpired?: boolean;
}
