import { faker } from "@faker-js/faker";
import { OrganizationModel } from "@/db/client/models";
import { BaseSeeder } from "./base-seeder";

export class OrganizationSeeder extends BaseSeeder {
  get name(): string {
    return "Organization";
  }

  async seedBaseData(): Promise<OrganizationModel[]> {
    // No base organizations required - all organizations are considered test/business data
    return [];
  }

  async seedTestData(): Promise<OrganizationModel[]> {
    const { organizations: count } = this.config.dataAmounts;
    if (count === 0) return [];

    const organizations: OrganizationModel[] = [];

    for (let i = 0; i < count; i++) {
      const organizationData = {
        id: this.generateUUID(),
        name: faker.company.name(),
        ...this.created(),
        ...this.updated(),
        ...this.deleted(),
      };

      try {
        const organization = await this.prisma.organization.upsert({
          where: { id: organizationData.id },
          update: organizationData,
          create: organizationData,
        });
        organizations.push(organization);
      } catch (error) {
        this.logger.error("Failed to create test organization", {
          error,
          data: organizationData,
        });
      }
    }

    return organizations;
  }
}
