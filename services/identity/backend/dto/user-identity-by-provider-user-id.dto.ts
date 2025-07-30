import { IsUUID } from "@roots-ai/platform-types/validations";

export interface UserIdentityByProviderUserIdDto {
  userId: string & IsUUID;
}
