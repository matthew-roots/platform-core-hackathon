import { faker } from "@faker-js/faker";
import { IdentityProviderModel } from "@/services/db/client/models";
import { BaseSeeder } from "./base-seeder";

export class IdentityProviderSeeder extends BaseSeeder {
  get name(): string {
    return "IdentityProvider";
  }

  async seedBaseData(): Promise<IdentityProviderModel[]> {
    // Base identity provider (Roots)
    const baseProvider = {
      id: this.config.defaults.defaultUserId,
      name: "Roots",
      domainHint: "rootsautomation.com",
      hostnames: ["rootsautomation.com", "roots.ai"],
      ...this.created(true),
      ...this.updated(0),
      ...this.deleted(0),
    };

    const provider = await this.upsertBaseData<IdentityProviderModel>(
      this.prisma.identityProvider,
      baseProvider,
      { id: this.config.defaults.defaultUserId },
    );

    return [provider];
  }

  async seedTestData(): Promise<IdentityProviderModel[]> {
    const { identityProviders: count } = this.config.dataAmounts;
    if (count === 0) return [];

    const providers: IdentityProviderModel[] = [];

    for (let i = 0; i < count; i++) {
      const providerData = {
        id: this.generateUUID(),
        name: faker.company.name(),
        domainHint: faker.internet.domainName(),
        hostnames: faker.helpers.multiple(() => faker.internet.domainName(), {
          count: { min: 1, max: 3 },
        }),
        ...this.created(),
        ...this.updated(),
        ...this.deleted(),
      };

      try {
        const provider = await this.prisma.identityProvider.upsert({
          where: { id: providerData.id },
          update: providerData,
          create: providerData,
        });
        providers.push(provider);
      } catch (error) {
        this.logger.error("Failed to create test identity provider", {
          error,
          data: providerData,
        });
      }
    }

    return providers;
  }
}
