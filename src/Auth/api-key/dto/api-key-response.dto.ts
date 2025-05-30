import { ApiKey } from "@/Auth/models";

export type ApiKeyResponseDto = Omit<
  ApiKey,
  "apiKeyHash" | "createdAt" | "createdBy" | "deletedAt" | "deletedBy"
> & {
  isExpired: boolean;
};
// export interface ApiKeyResponseDto {
//   id: ApiKey["id"];
//   tenantId: ApiKey["tenantId"];
//   projectIds: ApiKey["projectIds"];
//   apiKeyPrefix: ApiKey["apiKeyPrefix"];
//   expiresAt: ApiKey["expiresAt"];
//   isExpired: ApiKey["isExpired"];
// }
