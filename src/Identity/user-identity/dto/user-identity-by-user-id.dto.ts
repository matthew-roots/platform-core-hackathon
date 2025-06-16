import { IsUUID } from "@/_shared/validations";

export interface UserIdentityByUserIdDto {
  id: string & IsUUID; // This is the userId as per TypeSpec
}
