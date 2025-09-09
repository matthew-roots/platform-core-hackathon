import { faker } from "@faker-js/faker";
import { BaseSeeder } from "./base-seeder";
import { Org } from "@/db/client/client";

export class OrgSeeder extends BaseSeeder {
  private orgs: Org[] = [];

  get name(): string {
    return "OrgSeeder";
  }

  /**
   * Get created orgs
   */
  getOrgs(): Org[] {
    return this.orgs;
  }

  /**
   * Seed base data - creates the Test Organization
   */
  async seedBaseData(): Promise<Org[]> {
    const testOrg = await this.createTestOrg();
    return [testOrg];
  }

  /**
   * Seed test data - creates additional organizations
   */
  async seedTestData(): Promise<Org[]> {
    // Only create the base Test Organization, no additional test orgs
    return [];
  }

  /**
   * Run the seeder and collect all orgs
   */
  async run(): Promise<{ base: Org[]; test: Org[] }> {
    const result = await super.run();
    this.orgs = [...result.base, ...result.test];
    return result;
  }

  /**
   * Create the Test Organization
   */
  private async createTestOrg(): Promise<Org> {
    // Check if Test Organization already exists
    const existingOrg = await this.prisma.org.findFirst({
      where: { slug: "test-org" },
    });

    if (existingOrg) {
      this.logger.info("Test Organization already exists", { orgId: existingOrg.id });
      return existingOrg;
    }

    const org = await this.prisma.org.create({
      data: {
        id: this.generateUUID(),
        name: "Test Organization",
        slug: "test-org",
        createdAt: new Date(),
      },
    });

    this.logger.info("Created Test Organization", { orgId: org.id });
    return org;
  }

  /**
   * Create additional test organizations
   */
  private async createTestOrgs(): Promise<Org[]> {
    const orgCount = this.config.dataAmounts.users; // Reuse user count for orgs
    const orgs: Org[] = [];

    for (let i = 0; i < orgCount; i++) {
      const name = faker.company.name();
      const slug = faker.helpers.slugify(name).toLowerCase();

      const org = await this.prisma.org.create({
        data: {
          id: this.generateUUID(),
          name,
          slug: `${slug}-${i}`, // Ensure unique slug
          createdAt: faker.date.past({ years: 1 }),
        },
      });

      orgs.push(org);
    }

    this.logger.info(`Created ${orgCount} test organizations`);
    return orgs;
  }
}
