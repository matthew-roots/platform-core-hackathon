import { faker } from "@faker-js/faker";
import { UserModel, IdentityProviderModel } from "@/services/db/client/models";
import { BaseSeeder } from "./base-seeder";

export class UserSeeder extends BaseSeeder {
  private identityProviders: IdentityProviderModel[] = [];
  private users: UserModel[] = [];

  get name(): string {
    return "User";
  }

  /**
   * Set identity providers for user creation
   */
  setIdentityProviders(providers: IdentityProviderModel[]): void {
    this.identityProviders = providers;
  }

  /**
   * Get created users (for use by other seeders)
   */
  getUsers(): UserModel[] {
    return this.users;
  }

  async seedBaseData(): Promise<UserModel[]> {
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

    const user = await this.upsertBaseData<UserModel>(
      this.prisma.user,
      defaultUser,
      { id: this.config.defaults.defaultUserId },
    );

    this.users = [user];
    return [user];
  }

  async seedTestData(): Promise<UserModel[]> {
    const { users: count } = this.config.dataAmounts;
    if (count === 0) return [];

    const testUsers: UserModel[] = [];

    for (let i = 0; i < count; i++) {
      const firstName = faker.person.firstName();
      const lastName = faker.person.lastName();
      const status = faker.helpers.arrayElement([
        "INVITED",
        "ACTIVE",
        "DEACTIVATED",
      ]);

      const userData = {
        id: this.generateUUID(),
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
        const user = await this.prisma.user.upsert({
          where: { id: userData.id },
          update: userData,
          create: userData,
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

  private async createUserIdentity(user: UserModel): Promise<void> {
    if (this.identityProviders.length === 0) return;

    const identityProvider = faker.helpers.arrayElement(this.identityProviders);

    const userIdentity = {
      id: this.generateUUID(),
      userId: user.id,
      identityProviderId: identityProvider.id,
      identityProviderUserId: this.generateUUID(),
      createdAt: faker.date.past(),
      createdBy: user.id,
      deletedAt: null,
      deletedBy: null,
    };

    try {
      await this.prisma.userIdentity.upsert({
        where: { id: userIdentity.id },
        update: userIdentity,
        create: userIdentity,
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
