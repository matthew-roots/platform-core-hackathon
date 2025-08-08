import { tenantId } from "@roots-ai/platform-types/base-models";

export interface AuthenticateResponseDto {
  accessToken: string; // JWT format
  expiresIn: number;
  tenantId: tenantId;
}
