import { faker } from "@faker-js/faker";
import {
  UserTenantPermissionModel,
  UserTenantRoleModel,
  UserModel,
  TenantModel,
  PermissionModel,
  RoleModel,
} from "@/services/db/client/models";
import { BaseSeeder } from "./base-seeder";

export class UserTenantSeeder extends BaseSeeder {
  private users: UserModel[] = [];
  private tenants: TenantModel[] = [];
  private permissions: PermissionModel[] = [];
  private roles: RoleModel[] = [];

  get name(): string {
    return "UserTenant";
  }

  /**
   * Set users for user-tenant relationships
   */
  setUsers(users: UserModel[]): void {
    this.users = users;
  }

  /**
   * Set tenants for user-tenant relationships
   */
  setTenants(tenants: TenantModel[]): void {
    this.tenants = tenants;
  }

  /**
   * Set permissions for user-tenant permissions
   */
  setPermissions(permissions: PermissionModel[]): void {
    this.permissions = permissions;
  }

  /**
   * Set roles for user-tenant roles
   */
  setRoles(roles: RoleModel[]): void {
    this.roles = roles;
  }

  async seedBaseData(): Promise<
    (UserTenantPermissionModel | UserTenantRoleModel)[]
  > {
    // No base user-tenant relationships required
    return [];
  }

  async seedTestData(): Promise<
    (UserTenantPermissionModel | UserTenantRoleModel)[]
  > {
    if (this.users.length === 0 || this.tenants.length === 0) return [];

    const results: (UserTenantPermissionModel | UserTenantRoleModel)[] = [];

    // Create user-tenant relationships
    for (const user of this.users) {
      // Skip default user for test relationships
      if (user.id === this.config.defaults.defaultUserId) continue;

      // Assign user to 1-2 random tenants
      const assignedTenants = faker.helpers.arrayElements(this.tenants, {
        min: 1,
        max: Math.min(2, this.tenants.length),
      });

      for (const tenant of assignedTenants) {
        // Create user-tenant permissions
        const userPermissions = await this.createUserTenantPermissions(
          user,
          tenant,
        );
        results.push(...userPermissions);

        // Create user-tenant roles
        const userRoles = await this.createUserTenantRoles(user, tenant);
        results.push(...userRoles);
      }
    }

    return results;
  }

  private async createUserTenantPermissions(
    user: UserModel,
    tenant: TenantModel,
  ): Promise<UserTenantPermissionModel[]> {
    if (this.permissions.length === 0) return [];

    const { maxPermissionsPerUser } = this.config.dataAmounts;
    const permissions: UserTenantPermissionModel[] = [];

    // Assign random permissions to user for this tenant
    const assignedPermissions = faker.helpers.arrayElements(this.permissions, {
      min: 1,
      max: Math.min(maxPermissionsPerUser, this.permissions.length),
    });

    for (const permission of assignedPermissions) {
      try {
        // Check if user-tenant-permission already exists
        const exists = await this.recordExists(
          this.prisma.userTenantPermission,
          {
            userId: user.id,
            tenantId: tenant.id,
            permissionId: permission.id,
          },
        );

        if (!exists) {
          const userPermission = await this.prisma.userTenantPermission.create({
            data: {
              userId: user.id,
              tenantId: tenant.id,
              permissionId: permission.id,
              ...this.created(),
            },
          });
          permissions.push(userPermission);
        }
      } catch (error) {
        this.logger.error("Failed to create user tenant permission", {
          error,
          userId: user.id,
          tenantId: tenant.id,
          permissionId: permission.id,
        });
      }
    }

    return permissions;
  }

  private async createUserTenantRoles(
    user: UserModel,
    tenant: TenantModel,
  ): Promise<UserTenantRoleModel[]> {
    if (this.roles.length === 0) return [];

    const roles: UserTenantRoleModel[] = [];

    // Find applicable roles for this tenant (both global and tenant-specific)
    const applicableRoles = this.roles.filter(
      (role) => role.tenantId === null || role.tenantId === tenant.id,
    );

    if (applicableRoles.length === 0) return [];

    // Assign 1 role to the user for this tenant
    const assignedRole = faker.helpers.arrayElement(applicableRoles);

    try {
      // Check if user-tenant-role already exists
      const exists = await this.recordExists(this.prisma.userTenantRole, {
        userId: user.id,
        tenantId: tenant.id,
        roleId: assignedRole.id,
      });

      if (!exists) {
        const userRole = await this.prisma.userTenantRole.create({
          data: {
            userId: user.id,
            tenantId: tenant.id,
            roleId: assignedRole.id,
            ...this.created(),
          },
        });
        roles.push(userRole);
      }
    } catch (error) {
      this.logger.error("Failed to create user tenant role", {
        error,
        userId: user.id,
        tenantId: tenant.id,
        roleId: assignedRole.id,
      });
    }

    return roles;
  }
}
