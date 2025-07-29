import { tenantId } from "@/types/base-models";

export interface AuthenticateResponseDto {
  accessToken: string; // JWT format
  expiresIn: number;
  tenantId: tenantId;
}
