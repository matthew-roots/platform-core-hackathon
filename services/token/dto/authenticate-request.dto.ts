import { tenantId } from "@roots-ai/platform-types/base-models";
import { IsUUID } from "@/types/validations";

export interface AuthenticateRequestDto {
  apiKey?: string;
  // OR

  token?: string;
  tenantId?: tenantId & IsUUID;
}
