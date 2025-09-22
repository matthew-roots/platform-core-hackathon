import { organizationId } from "@roots-ai/platform-types/base-models";

export interface AuthenticateResponseDto {
  accessToken: string; // JWT format
  expiresIn: number;
  organizationId: organizationId;
}
