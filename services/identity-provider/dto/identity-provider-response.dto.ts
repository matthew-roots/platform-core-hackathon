import type { IdentityProvider } from "@roots-ai/platform-types/identity-provider";

export interface IdentityProviderResponseDto {
  id: IdentityProvider["id"];
  name: IdentityProvider["name"];
  domainHint: IdentityProvider["domainHint"];
  hostnames: IdentityProvider["hostnames"];
  createdAt: Date;
  updatedAt?: Date | null;
}
