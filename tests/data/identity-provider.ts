import { identityProviderService } from "@roots-ai/platform-services/identity-provider/identity-provider.service";
import { faker } from "@faker-js/faker";

export async function createTestIdentityProvider(
  organizationId: string,
  overrides?: {
    name?: string;
    domainHint?: string;
    hostnames?: string[];
  },
) {
  const domain = faker.internet.domainName();
  const data = {
    organizationId,
    name: faker.company.name(),
    domainHint: faker.string.alphanumeric(10),
    hostnames: [domain],
    ...overrides,
  };

  return identityProviderService.create(data);
}

export async function deleteTestIdentityProvider(identityProviderId: string) {
  return identityProviderService.delete(identityProviderId);
}
