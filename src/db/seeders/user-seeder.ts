import { faker } from "@faker-js/faker";
import { User, UserIdentity, IdentityProvider } from "../client";
import { BaseSeeder } from "./base-seeder";

export class UserSeeder extends BaseSeeder {
  private identityProviders: IdentityProvider[] = [];
  private users: User[] = [];

  get name(): string {
    return "User";
  }

  /**
   * Set identity providers for user creation
   */
  setIdentityProviders(providers: IdentityProvider[]): void {
    this.identityProviders = providers;
  }

  /**
   * Get created users (for use by other seeders)
   */
  getUsers(): User[] {
    return this.users;
  }

  async seedBaseData(): Promise<User[]> {
    // Default system user
    const defaultUser = {
      id: this.config.defaults.defaultUserId,
      firstName: "System",
      lastName: "User",
      email: "system@roots.ai",
      status: "DEACTIVATED" as const,
      createdAt: new Date(),
      createdBy: this.config.defaults.defaultUserId,
      updatedAt: null,
      updatedBy: null,
      activatedAt: new Date(),
      deletedAt: null,
      deletedBy: null,
    };

    const user = await this.upsertBaseData<User>(
      this.prisma.user,
      defaultUser,
      { id: this.config.defaults.defaultUserId },
    );

    this.users = [user];
    return [user];
  }

  async seedTestData(): Promise<User[]> {
    const { users: count } = this.config.dataAmounts;
    if (count === 0) return [];

    const testUsers: User[] = [];

    for (let i = 0; i < count; i++) {
      const firstName = faker.person.firstName();
      const lastName = faker.person.lastName();
      const status = faker.helpers.arrayElement([
        "INVITED",
        "ACTIVE",
        "DEACTIVATED",
      ]);

      const userData = {
        id: faker.string.uuid(),
        firstName,
        lastName,
        email: faker.internet.email({ firstName, lastName }),
        status,
        createdAt: faker.date.past(),
        createdBy: this.getRandomUserId(),
        ...this.updated(),
        activatedAt: status !== "INVITED" ? faker.date.recent() : null,
        ...this.deleted(status === "DEACTIVATED" ? 1 : 0.1),
      };

      try {
        const user = await this.prisma.user.create({
          data: userData,
        });
        testUsers.push(user);

        // Create user identity if not deleted
        if (!user.deletedAt && this.identityProviders.length > 0) {
          await this.createUserIdentity(user);
        }
      } catch (error) {
        this.logger.error("Failed to create test user", {
          error,
          data: userData,
        });
      }
    }

    this.users.push(...testUsers);
    return testUsers;
  }

  protected getRandomUserId(): string {
    if (this.users.length === 0) {
      return this.config.defaults.defaultUserId;
    }
    return faker.helpers.arrayElement(this.users).id;
  }

  private async createUserIdentity(user: User): Promise<void> {
    if (this.identityProviders.length === 0) return;

    const identityProvider = faker.helpers.arrayElement(this.identityProviders);

    try {
      await this.prisma.userIdentity.create({
        data: {
          id: faker.string.uuid(),
          userId: user.id,
          identityProviderId: identityProvider.id,
          identityProviderUserId: faker.string.uuid(),
          createdAt: faker.date.past(),
          createdBy: user.id,
          deletedAt: null,
          deletedBy: null,
        },
      });
    } catch (error) {
      this.logger.error("Failed to create user identity", {
        error,
        userId: user.id,
        identityProviderId: identityProvider.id,
      });
    }
  }
}
