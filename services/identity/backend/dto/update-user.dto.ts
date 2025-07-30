import { MinLen, MaxLen, IsEmail } from "encore.dev/validate";
import { IsUUID } from "@roots-ai/platform-types/validations";
import { UserStatus } from "@/identity/backend/models/models";

export interface UpdateUserDto {
  id: string & IsUUID;
  firstName?: string & (MinLen<1> & MaxLen<255>);
  lastName?: string & (MinLen<1> & MaxLen<255>);
  status?: UserStatus;
  email?: string & IsEmail;
}
