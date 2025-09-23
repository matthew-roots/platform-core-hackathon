import type { ApiKey } from "@roots-ai/platform-types/api-key";

export interface ApiKeyResponseDto {
  id: ApiKey["id"];
  organizationId: ApiKey["organizationId"];
  projectIds: ApiKey["projectIds"];
  apiKeyPrefix: ApiKey["apiKeyPrefix"];
  expiresAt: ApiKey["expiresAt"];
  isExpired?: boolean;
}
