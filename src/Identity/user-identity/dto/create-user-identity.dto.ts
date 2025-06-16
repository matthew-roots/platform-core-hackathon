import { IsUUID } from "@/_shared/validations";

export interface CreateUserIdentityDto {
  userId: string & IsUUID;
  identityProviderId: string & IsUUID;
  identityProviderUserId: string;
}
