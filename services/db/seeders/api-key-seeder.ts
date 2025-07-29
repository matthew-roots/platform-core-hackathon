import { faker } from "@faker-js/faker";
import {
  ApiKeyModel,
  TenantModel,
  ProjectModel,
  PermissionModel,
  RoleModel,
} from "@/services/db/client/models";
import { BaseSeeder } from "./base-seeder";
import { generateApiKeyData } from "@/services/identity/backend/services/api-key.service";

export class ApiKeySeeder extends BaseSeeder {
  private tenants: TenantModel[] = [];
  private projects: ProjectModel[] = [];
  private permissions: PermissionModel[] = [];
  private roles: RoleModel[] = [];

  get name(): string {
    return "ApiKey";
  }

  /**
   * Set tenants for API key creation
   */
  setTenants(tenants: TenantModel[]): void {
    this.tenants = tenants;
  }

  /**
   * Set projects for API key project assignment
   */
  setProjects(projects: ProjectModel[]): void {
    this.projects = projects;
  }

  /**
   * Set permissions for API key permission assignment
   */
  setPermissions(permissions: PermissionModel[]): void {
    this.permissions = permissions;
  }

  /**
   * Set roles for API key role assignment
   */
  setRoles(roles: RoleModel[]): void {
    this.roles = roles;
  }

  async seedBaseData(): Promise<ApiKeyModel[]> {
    // No base API keys required - all are tenant-specific
    return [];
  }

  async seedTestData(): Promise<ApiKeyModel[]> {
    const { apiKeys: count } = this.config.dataAmounts;
    if (count === 0 || this.tenants.length === 0) return [];

    const apiKeys: ApiKeyModel[] = [];

    for (let i = 0; i < count; i++) {
      try {
        const { apiKey, apiKeyHash, apiKeyPrefix } = await generateApiKeyData();
        const tenant = faker.helpers.arrayElement(this.tenants);

        // Get projects for this tenant
        const tenantProjects = this.projects.filter(
          (p) => p.tenantId === tenant.id,
        );
        const selectedProjects =
          tenantProjects.length > 0
            ? faker.helpers.arrayElements(tenantProjects, {
                min: 1,
                max: Math.min(3, tenantProjects.length),
              })
            : [];

        // Get random permissions (2-5 permissions)
        const selectedPermissions =
          i > 0
            ? faker.helpers.arrayElements(this.permissions, { min: 2, max: 5 })
            : [...this.permissions];

        // Always assign ANNOTATOR role
        const annotatorRole = this.roles.find((r) => r.name === "ANNOTATOR");
        const selectedRoles = annotatorRole ? [annotatorRole] : [];

        const apiKeyData = {
          id: this.generateUUID(),
          tenantId: tenant.id,
          apiKeyPrefix,
          apiKeyHash,
          projectIds: selectedProjects.map((p) => p.id),
          expiresAt: faker.datatype.boolean(0.7)
            ? faker.date.future({ years: 1 })
            : null,
          ...this.created(),
          ...this.deleted(0.2), // Some API keys might be deleted
        };

        const createdApiKey = await this.prisma.apiKey.create({
          data: apiKeyData,
        });

        // Create API key permissions relationships
        if (selectedPermissions.length > 0) {
          await this.prisma.apiKeyPermission.createMany({
            data: selectedPermissions.map((permission) => ({
              apiKeyId: createdApiKey.id,
              tenantId: tenant.id,
              permissionId: permission.id,
              ...this.created(),
            })),
          });
        }

        // Create API key roles relationships
        if (selectedRoles.length > 0) {
          await this.prisma.apiKeyRole.createMany({
            data: selectedRoles.map((role) => ({
              apiKeyId: createdApiKey.id,
              tenantId: tenant.id,
              roleId: role.id,
              ...this.created(),
            })),
          });
        }

        apiKeys.push(createdApiKey);

        this.logger.info(
          `Generated ${createdApiKey.deletedAt ? "DELETED" : "ACTIVE"} API Key`,
          {
            apiKey: apiKey,
            id: createdApiKey.id,
            tenantId: tenant.id,
            permissionsCount: selectedPermissions.length,
            rolesCount: selectedRoles.length,
            roles: selectedRoles.map((r) => r.name),
          },
        );
      } catch (error) {
        this.logger.error("Failed to create API key", { error });
      }
    }

    return apiKeys;
  }
}
