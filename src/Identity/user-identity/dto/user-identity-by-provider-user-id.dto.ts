import { IsUUID } from "@/_shared/validations";

export interface UserIdentityByProviderUserIdDto {
  userId: string & IsUUID;
}
