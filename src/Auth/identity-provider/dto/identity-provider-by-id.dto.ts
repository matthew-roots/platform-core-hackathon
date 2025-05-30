import { IsUUID } from "@/_shared/validations";

export interface IdentityProviderByIdDto {
  id: string & IsUUID;
}
