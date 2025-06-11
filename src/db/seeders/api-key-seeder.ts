import { faker } from "@faker-js/faker";
import { ApiKey, Tenant, Project, Permission, Role } from "../client";
import { BaseSeeder } from "./base-seeder";
import { generateApiKeyData } from "../../Auth/api-key/service";

export class ApiKeySeeder extends BaseSeeder {
  private tenants: Tenant[] = [];
  private projects: Project[] = [];
  private permissions: Permission[] = [];
  private roles: Role[] = [];

  get name(): string {
    return "ApiKey";
  }

  /**
   * Set tenants for API key creation
   */
  setTenants(tenants: Tenant[]): void {
    this.tenants = tenants;
  }

  /**
   * Set projects for API key project assignment
   */
  setProjects(projects: Project[]): void {
    this.projects = projects;
  }

  /**
   * Set permissions for API key permission assignment
   */
  setPermissions(permissions: Permission[]): void {
    this.permissions = permissions;
  }

  /**
   * Set roles for API key role assignment
   */
  setRoles(roles: Role[]): void {
    this.roles = roles;
  }

  async seedBaseData(): Promise<ApiKey[]> {
    // No base API keys required - all are tenant-specific
    return [];
  }

  async seedTestData(): Promise<ApiKey[]> {
    const { apiKeys: count } = this.config.dataAmounts;
    if (count === 0 || this.tenants.length === 0) return [];

    const apiKeys: ApiKey[] = [];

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
          this.permissions.length > 0
            ? faker.helpers.arrayElements(this.permissions, { min: 2, max: 5 })
            : [];

        // Always assign ANNOTATOR role
        const annotatorRole = this.roles.find((r) => r.name === "ANNOTATOR");
        const selectedRoles = annotatorRole ? [annotatorRole] : [];

        const apiKeyData = {
          id: faker.string.uuid(),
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
