import { organizationId } from "@roots-ai/platform-types/base-models";
import { IsUUID } from "@/types/validations";

export interface AuthenticateRequestDto {
  apiKey?: string;
  // OR

  token?: string;
  organizationId?: organizationId & IsUUID;
}
