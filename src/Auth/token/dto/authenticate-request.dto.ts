import { tenantId } from "@/_shared/base-models";
import { IsUUID } from "@/_shared/validations";
import { AuthParams } from "@/Auth/models";

export interface AuthenticateRequestDto extends AuthParams {
  apiKey?: string;

  // OR

  token?: string;
  tenantId?: tenantId & IsUUID;
}
