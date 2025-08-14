import { identityProviderService } from "@roots-ai/platform-services/identity-provider/identity-provider.service";
import { faker } from "@faker-js/faker";

export async function createTestIdentityProvider(
  tenantId: string,
  overrides?: {
    name?: string;
    domainHint?: string;
    hostnames?: string[];
  },
) {
  const domain = faker.internet.domainName();
  const data = {
    tenantId,
    name: faker.company.name(),
    domainHint: `https://login.microsoftonline.com/${faker.string.uuid()}/oauth2/v2.0/authorize`,
    hostnames: [`https://${domain}`],
    ...overrides,
  };

  return identityProviderService.create(data);
}

export async function deleteTestIdentityProvider(identityProviderId: string) {
  return identityProviderService.delete(identityProviderId);
}
