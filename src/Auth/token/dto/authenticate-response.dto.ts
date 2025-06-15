import { tenantId } from "@/_shared/base-models";

export interface AuthenticateResponseDto {
  accessToken: string; // JWT format
  expiresIn: number;
  tenantId: tenantId;
}
