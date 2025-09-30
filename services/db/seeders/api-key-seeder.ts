import { faker } from "@faker-js/faker";
import {
  ApiKeyModel,
  OrganizationModel,
  ProjectModel,
  PermissionModel,
  RoleModel,
} from "@/db/client/models";
import { BaseSeeder } from "./base-seeder";
import { generateApiKeyData } from "@/api-key/api-key.service";

export class ApiKeySeeder extends BaseSeeder {
  private organizations: OrganizationModel[] = [];
  private projects: ProjectModel[] = [];
  private permissions: PermissionModel[] = [];
  private roles: RoleModel[] = [];
  private apiKeyMap = new Map<string, string>(); // Map of apiKeyId to full apiKey
  private projectsWithFlows: string[] = []; // Project IDs that have flows

  get name(): string {
    return "ApiKey";
  }

  /**
   * Set organizations for API key creation
   */
  setOrganizations(organizations: OrganizationModel[]): void {
    this.organizations = organizations;
  }

  /**
   * Set projects for API key project assignment
   */
  setProjects(projects: ProjectModel[]): void {
    this.projects = projects;
  }

  /**
   * Set project IDs that have flows (these will be prioritized in API key assignment)
   */
  setProjectsWithFlows(projectIds: string[]): void {
    this.projectsWithFlows = projectIds;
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
    // No base API keys required - all are organization-specific
    return [];
  }

  async seedTestData(): Promise<ApiKeyModel[]> {
    const { apiKeys: count } = this.config.dataAmounts;
    if (count === 0 || this.organizations.length === 0) return [];

    const apiKeys: ApiKeyModel[] = [];

    for (let i = 0; i < count; i++) {
      try {
        const { apiKey, apiKeyHash, apiKeyPrefix } = await generateApiKeyData();

        // For first API key, use flow project's org if available
        let organization: OrganizationModel;
        if (i === 0 && this.projectsWithFlows.length > 0) {
          const flowProject = this.projects.find(p => p.id === this.projectsWithFlows[0]);
          organization = flowProject
            ? this.organizations.find(o => o.id === flowProject.organizationId)!
            : faker.helpers.arrayElement(this.organizations);
        } else {
          organization = faker.helpers.arrayElement(this.organizations);
        }

        // Get projects for this organization
        const organizationProjects = this.projects.filter(
          (p) => p.organizationId === organization.id,
        );

        // Prioritize projects with flows, then add random others
        const orgProjectsWithFlows = organizationProjects.filter(p =>
          this.projectsWithFlows.includes(p.id)
        );
        const orgProjectsWithoutFlows = organizationProjects.filter(p =>
          !this.projectsWithFlows.includes(p.id)
        );

        const selectedProjects: ProjectModel[] = [];

        // Always include projects with flows first
        if (orgProjectsWithFlows.length > 0) {
          selectedProjects.push(...orgProjectsWithFlows);
        }

        // Add random projects without flows if we haven't hit max (3)
        const remainingSlots = Math.min(3, organizationProjects.length) - selectedProjects.length;
        if (remainingSlots > 0 && orgProjectsWithoutFlows.length > 0) {
          const additionalProjects = faker.helpers.arrayElements(orgProjectsWithoutFlows, {
            min: 0,
            max: Math.min(remainingSlots, orgProjectsWithoutFlows.length),
          });
          selectedProjects.push(...additionalProjects);
        }

        // If no projects at all, fall back to random selection
        if (selectedProjects.length === 0 && organizationProjects.length > 0) {
          selectedProjects.push(...faker.helpers.arrayElements(organizationProjects, {
            min: 1,
            max: Math.min(3, organizationProjects.length),
          }));
        }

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
          organizationId: organization.id,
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
              organizationId: organization.id,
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
              organizationId: organization.id,
              roleId: role.id,
              ...this.created(),
            })),
          });
        }

        apiKeys.push(createdApiKey);

        // Store the full API key for later use
        this.apiKeyMap.set(createdApiKey.id, apiKey);

        this.logger.info(
          `Generated ${createdApiKey.deletedAt ? "DELETED" : "ACTIVE"} API Key`,
          {
            apiKey: apiKey,
            id: createdApiKey.id,
            organizationId: organization.id,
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

  /**
   * Get the full API key for a given API key ID
   */
  getFullApiKey(apiKeyId: string): string | undefined {
    return this.apiKeyMap.get(apiKeyId);
  }

  /**
   * Get all full API keys as a map
   */
  getApiKeyMap(): Map<string, string> {
    return this.apiKeyMap;
  }
}
