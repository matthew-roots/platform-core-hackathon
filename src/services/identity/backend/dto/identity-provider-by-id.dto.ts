import { IsUUID } from "@/types/validations";

export interface IdentityProviderByIdDto {
  id: string & IsUUID;
}
