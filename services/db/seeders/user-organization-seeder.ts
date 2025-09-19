import { faker } from "@faker-js/faker";
import {
  UserOrganizationPermissionModel,
  UserOrganizationRoleModel,
  UserModel,
  OrganizationModel,
  PermissionModel,
  RoleModel,
} from "@/db/client/models";
import { BaseSeeder } from "./base-seeder";

export class UserOrganizationSeeder extends BaseSeeder {
  private users: UserModel[] = [];
  private organizations: OrganizationModel[] = [];
  private permissions: PermissionModel[] = [];
  private roles: RoleModel[] = [];

  get name(): string {
    return "UserOrganization";
  }

  /**
   * Set users for user-organization relationships
   */
  setUsers(users: UserModel[]): void {
    this.users = users;
  }

  /**
   * Set organizations for user-organization relationships
   */
  setOrganizations(organizations: OrganizationModel[]): void {
    this.organizations = organizations;
  }

  /**
   * Set permissions for user-organization permissions
   */
  setPermissions(permissions: PermissionModel[]): void {
    this.permissions = permissions;
  }

  /**
   * Set roles for user-organization roles
   */
  setRoles(roles: RoleModel[]): void {
    this.roles = roles;
  }

  async seedBaseData(): Promise<
    (UserOrganizationPermissionModel | UserOrganizationRoleModel)[]
  > {
    // No base user-organization relationships required
    return [];
  }

  async seedTestData(): Promise<
    (UserOrganizationPermissionModel | UserOrganizationRoleModel)[]
  > {
    if (this.users.length === 0 || this.organizations.length === 0) return [];

    const results: (
      | UserOrganizationPermissionModel
      | UserOrganizationRoleModel
    )[] = [];

    // Create user-organization relationships
    for (const user of this.users) {
      // Skip default user for test relationships
      if (user.id === this.config.defaults.defaultUserId) continue;

      // Assign user to 1-2 random organizations
      const assignedOrganizations = faker.helpers.arrayElements(
        this.organizations,
        {
          min: 1,
          max: Math.min(2, this.organizations.length),
        },
      );

      for (const organization of assignedOrganizations) {
        // Create user-organization permissions
        const userPermissions = await this.createUserOrganizationPermissions(
          user,
          organization,
        );
        results.push(...userPermissions);

        // Create user-organization roles
        const userRoles = await this.createUserOrganizationRoles(
          user,
          organization,
        );
        results.push(...userRoles);
      }
    }

    return results;
  }

  private async createUserOrganizationPermissions(
    user: UserModel,
    organization: OrganizationModel,
  ): Promise<UserOrganizationPermissionModel[]> {
    if (this.permissions.length === 0) return [];

    const { maxPermissionsPerUser } = this.config.dataAmounts;
    const permissions: UserOrganizationPermissionModel[] = [];

    // Assign random permissions to user for this organization
    const assignedPermissions = faker.helpers.arrayElements(this.permissions, {
      min: 1,
      max: Math.min(maxPermissionsPerUser, this.permissions.length),
    });

    for (const permission of assignedPermissions) {
      try {
        // Check if user-organization-permission already exists
        const exists = await this.recordExists(
          this.prisma.userOrganizationPermission,
          {
            userId: user.id,
            organizationId: organization.id,
            permissionId: permission.id,
          },
        );

        if (!exists) {
          const userPermission =
            await this.prisma.userOrganizationPermission.create({
              data: {
                userId: user.id,
                organizationId: organization.id,
                permissionId: permission.id,
                ...this.created(),
              },
            });
          permissions.push(userPermission);
        }
      } catch (error) {
        this.logger.error("Failed to create user organization permission", {
          error,
          userId: user.id,
          organizationId: organization.id,
          permissionId: permission.id,
        });
      }
    }

    return permissions;
  }

  private async createUserOrganizationRoles(
    user: UserModel,
    organization: OrganizationModel,
  ): Promise<UserOrganizationRoleModel[]> {
    if (this.roles.length === 0) return [];

    const roles: UserOrganizationRoleModel[] = [];

    // Find applicable roles for this organization (both global and organization-specific)
    const applicableRoles = this.roles.filter(
      (role) =>
        role.organizationId === null || role.organizationId === organization.id,
    );

    if (applicableRoles.length === 0) return [];

    // Assign 1 role to the user for this organization
    const assignedRole = faker.helpers.arrayElement(applicableRoles);

    try {
      // Check if user-organization-role already exists
      const exists = await this.recordExists(this.prisma.userOrganizationRole, {
        userId: user.id,
        organizationId: organization.id,
        roleId: assignedRole.id,
      });

      if (!exists) {
        const userRole = await this.prisma.userOrganizationRole.create({
          data: {
            userId: user.id,
            organizationId: organization.id,
            roleId: assignedRole.id,
            ...this.created(),
          },
        });
        roles.push(userRole);
      }
    } catch (error) {
      this.logger.error("Failed to create user organization role", {
        error,
        userId: user.id,
        organizationId: organization.id,
        roleId: assignedRole.id,
      });
    }

    return roles;
  }
}
