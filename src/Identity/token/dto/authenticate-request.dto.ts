import { tenantId } from "@/_shared/base-models";
import { IsUUID } from "@/_shared/validations";

export interface AuthenticateRequestDto {
  apiKey?: string;
  // OR

  token?: string;
  tenantId?: tenantId & IsUUID;
}
