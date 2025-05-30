import type { IdentityProvider } from "@/Auth/models";

export interface IdentityProviderResponseDto {
  id: IdentityProvider["id"];
  name: IdentityProvider["name"];
  domainHint: IdentityProvider["domainHint"];
  hostnames: IdentityProvider["hostnames"];
  createdAt: Date;
  updatedAt?: Date | null;
}
