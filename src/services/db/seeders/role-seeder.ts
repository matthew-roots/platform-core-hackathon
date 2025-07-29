import { faker } from "@faker-js/faker";
import {
  RoleModel,
  PermissionModel,
  TenantModel,
} from "@/services/db/client/models";
import { BaseSeeder } from "./base-seeder";

export class RoleSeeder extends BaseSeeder {
  private permissions: PermissionModel[] = [];
  private tenants: TenantModel[] = [];

  get name(): string {
    return "Role";
  }

  /**
   * Set permissions for role creation
   */
  setPermissions(permissions: PermissionModel[]): void {
    this.permissions = permissions;
  }

  /**
   * Set tenants for tenant-specific roles
   */
  setTenants(tenants: TenantModel[]): void {
    this.tenants = tenants;
  }

  async seedBaseData(): Promise<RoleModel[]> {
    const baseRoleNames = ["ROOTS_INTERNAL_ADMIN", "ADMIN", "ANNOTATOR"];
    const roles: RoleModel[] = [];

    for (const name of baseRoleNames) {
      // Check if role already exists
      const exists = await this.recordExists(this.prisma.role, {
        name,
        tenantId: null,
      });

      if (!exists) {
        const role = await this.prisma.role.create({
          data: {
            id: this.generateUUID(),
            tenantId: null, // Global roles
            name,
            ...this.created(true),
            ...this.updated(0),
            ...this.deleted(0),
          },
        });
        roles.push(role);

        // Create role permissions
        await this.createRolePermissions(role);
      } else {
        // Get existing role
        const existing = await this.prisma.role.findFirst({
          where: { name, tenantId: null },
        });
        if (existing) {
          roles.push(existing);
        }
      }
    }

    return roles;
  }

  async seedTestData(): Promise<RoleModel[]> {
    const { maxRolesPerTenant } = this.config.dataAmounts;
    if (maxRolesPerTenant === 0 || this.tenants.length === 0) return [];

    const roles: RoleModel[] = [];

    for (const tenant of this.tenants) {
      const roleCount = faker.helpers.rangeToNumber({
        min: 0,
        max: maxRolesPerTenant,
      });

      for (let i = 0; i < roleCount; i++) {
        const roleName = faker.word
          .noun({ length: { min: 3, max: 5 } })
          .toUpperCase();

        const role = {
          id: this.generateUUID(),
          tenantId: tenant.id,
          name: roleName,
          ...this.created(),
          ...this.updated(),
          ...this.deleted(0.1), // Lower deletion probability for roles
        };
        roles.push(role);

        try {
          await this.prisma.role.upsert({
            where: { id: role.id },
            update: role,
            create: role,
          });

          // Create some permissions for this role
          await this.createRolePermissions(role);
        } catch (error) {
          this.logger.error("Failed to create test role", {
            error,
            tenantId: tenant.id,
            roleName,
          });
        }
      }
    }

    return roles;
  }

  private async createRolePermissions(role: RoleModel): Promise<void> {
    if (this.permissions.length === 0) return;

    let permissionsForRole: PermissionModel[] = [];

    // Define permissions based on role name
    switch (role.name) {
      case "ROOTS_INTERNAL_ADMIN":
        permissionsForRole = this.permissions;
        break;

      case "ADMIN":
        permissionsForRole = this.permissions.filter(
          (permission) =>
            permission.scope !== "tenant" && permission.action !== "delete",
        );
        break;

      case "ANNOTATOR":
        permissionsForRole = this.permissions.filter(
          (permission) =>
            permission.scope === "project" && permission.action !== "create",
        );
        break;

      default:
        // For test roles, assign random permissions
        permissionsForRole = faker.helpers.arrayElements(
          this.permissions.filter(
            (permission) =>
              permission.action !== "delete" && permission.action !== "create",
          ),
          { min: 2, max: 8 },
        );
        break;
    }

    // Create role permissions
    for (const permission of permissionsForRole) {
      try {
        const exists = await this.recordExists(this.prisma.rolePermissions, {
          roleId: role.id,
          permissionId: permission.id,
          tenantId: role.tenantId,
        });

        if (!exists) {
          await this.prisma.rolePermissions.create({
            data: {
              roleId: role.id,
              tenantId: role.tenantId,
              permissionId: permission.id,
              ...this.created(role.tenantId === null),
            },
          });
        }
      } catch (error) {
        this.logger.error("Failed to create role permission", {
          error,
          roleId: role.id,
          permissionId: permission.id,
        });
      }
    }
  }
}
