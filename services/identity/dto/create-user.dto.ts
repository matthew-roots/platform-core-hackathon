import { MinLen, MaxLen, IsEmail } from "encore.dev/validate";

export interface CreateUserDto {
  firstName?: string & (MinLen<1> & MaxLen<255>);
  lastName?: string & (MinLen<1> & MaxLen<255>);
  email: string & IsEmail;
}
