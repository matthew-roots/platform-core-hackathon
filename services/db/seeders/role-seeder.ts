import { faker } from "@faker-js/faker";
import {
  RoleModel,
  PermissionModel,
  OrganizationModel,
} from "@/db/client/models";
import { BaseSeeder } from "./base-seeder";

export class RoleSeeder extends BaseSeeder {
  private permissions: PermissionModel[] = [];
  private organizations: OrganizationModel[] = [];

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
   * Set organizations for organization-specific roles
   */
  setOrganizations(organizations: OrganizationModel[]): void {
    this.organizations = organizations;
  }

  async seedBaseData(): Promise<RoleModel[]> {
    const baseRoleNames = ["ROOTS_INTERNAL_ADMIN", "ADMIN", "ANNOTATOR"];
    const roles: RoleModel[] = [];

    for (const name of baseRoleNames) {
      // Check if role already exists
      const exists = await this.recordExists(this.prisma.role, {
        name,
        organizationId: null,
      });

      if (!exists) {
        const role = await this.prisma.role.create({
          data: {
            id: this.generateUUID(),
            organizationId: null, // Global roles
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
          where: { name, organizationId: null },
        });
        if (existing) {
          roles.push(existing);
        }
      }
    }

    return roles;
  }

  async seedTestData(): Promise<RoleModel[]> {
    const { maxRolesPerOrganization } = this.config.dataAmounts;
    if (maxRolesPerOrganization === 0 || this.organizations.length === 0)
      return [];

    const roles: RoleModel[] = [];

    for (const organization of this.organizations) {
      const roleCount = faker.helpers.rangeToNumber({
        min: 0,
        max: maxRolesPerOrganization,
      });

      for (let i = 0; i < roleCount; i++) {
        const roleName = faker.word
          .noun({ length: { min: 3, max: 5 } })
          .toUpperCase();

        const role = {
          id: this.generateUUID(),
          organizationId: organization.id,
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
            organizationId: organization.id,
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
            permission.scope !== "organization" &&
            permission.action !== "delete",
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
          organizationId: role.organizationId,
        });

        if (!exists) {
          await this.prisma.rolePermissions.create({
            data: {
              roleId: role.id,
              organizationId: role.organizationId,
              permissionId: permission.id,
              ...this.created(role.organizationId === null),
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
