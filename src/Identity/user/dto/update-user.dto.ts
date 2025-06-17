import { MinLen, MaxLen, IsEmail } from "encore.dev/validate";
import { IsUUID } from "@/_shared/validations";
import { UserStatus } from "@/Identity/models";

export interface UpdateUserDto {
  id: string & IsUUID;
  firstName?: string & (MinLen<1> & MaxLen<255>);
  lastName?: string & (MinLen<1> & MaxLen<255>);
  status?: UserStatus;
  email?: string & IsEmail;
}
