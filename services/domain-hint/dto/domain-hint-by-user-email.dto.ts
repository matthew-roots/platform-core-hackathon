import { IsEmail } from "encore.dev/validate";

export interface DomainHintByUserEmailDto {
  email: string & IsEmail;
}
