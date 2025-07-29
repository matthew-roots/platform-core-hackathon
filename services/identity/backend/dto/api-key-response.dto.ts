import { ApiKey } from "@/services/identity/backend/models/models";

export interface ApiKeyResponseDto {
  id: ApiKey["id"];
  tenantId: ApiKey["tenantId"];
  projectIds: ApiKey["projectIds"];
  apiKeyPrefix: ApiKey["apiKeyPrefix"];
  expiresAt: ApiKey["expiresAt"];
  isExpired?: boolean;
}
