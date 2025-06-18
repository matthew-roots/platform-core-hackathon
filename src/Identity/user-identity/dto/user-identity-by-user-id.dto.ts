import { IsUUID } from "@/_shared/validations";

export interface UserIdentityByUserIdDto {
  userId: string & IsUUID; // This is the userId as per TypeSpec
}
