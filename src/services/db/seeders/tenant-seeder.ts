import { faker } from "@faker-js/faker";
import { TenantModel } from "@/services/db/client/models";
import { BaseSeeder } from "./base-seeder";

export class TenantSeeder extends BaseSeeder {
  get name(): string {
    return "Tenant";
  }

  async seedBaseData(): Promise<TenantModel[]> {
    // No base tenants required - all tenants are considered test/business data
    return [];
  }

  async seedTestData(): Promise<TenantModel[]> {
    const { tenants: count } = this.config.dataAmounts;
    if (count === 0) return [];

    const tenants: TenantModel[] = [];

    for (let i = 0; i < count; i++) {
      const tenantData = {
        id: this.generateUUID(),
        name: faker.company.name(),
        ...this.created(),
        ...this.updated(),
        ...this.deleted(),
      };

      try {
        const tenant = await this.prisma.tenant.upsert({
          where: { id: tenantData.id },
          update: tenantData,
          create: tenantData,
        });
        tenants.push(tenant);
      } catch (error) {
        this.logger.error("Failed to create test tenant", {
          error,
          data: tenantData,
        });
      }
    }

    return tenants;
  }
}
