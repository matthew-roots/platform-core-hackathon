import { IsUUID } from "@/types/validations";

export interface UserIdentityByProviderUserIdDto {
  userId: string & IsUUID;
}
