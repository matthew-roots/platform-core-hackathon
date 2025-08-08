import { IsUUID } from "@roots-ai/platform-types/validations";

export interface UserIdentityByUserIdDto {
  userId: string & IsUUID; // This is the userId as per TypeSpec
}
