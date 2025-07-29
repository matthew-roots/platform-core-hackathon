import { IsUUID } from "@/types/validations";

export interface CreateUserIdentityDto {
  userId: string & IsUUID;
  identityProviderId: string & IsUUID;
  identityProviderUserId: string;
}
