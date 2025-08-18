import { IsUUID } from "@roots-ai/platform-types/validations";

export interface IdentityProviderByIdDto {
  id: string & IsUUID;
}
