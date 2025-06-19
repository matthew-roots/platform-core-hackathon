import { APIError } from "encore.dev/api";
import { platformEntity, projectEntity } from "@/_shared/entities";
import { ApiPermission } from "@/_shared/permissions/decorator";
import { hasPermissionTo } from "@/_shared/permissions/has-permission-to";
import {
  getAuthDataOrThrow,
  singleResponse,
  paginatedResponse,
  checkTenantAccess,
  checkProjectAccess,
  noContentResponse,
} from "@/_shared/utils";
import { projectService } from "@/Tenant/project/service";
import { CreateProjectDto } from "@/Tenant/project/dto/create-project.dto";
import { ListProjectsDto } from "@/Tenant/project/dto/list-projects.dto";
import { UpdateProjectDto } from "@/Tenant/project/dto/update-project.dto";
import { ProjectByIdDto } from "@/Tenant/project/dto/project-by-id.dto";
import { UserProjectDto } from "@/Tenant/project/dto/user-project.dto";
import { ProjectResponseDto } from "@/Tenant/project/dto/project-response.dto";

export class ProjectController {
  @ApiPermission(projectEntity, "list")
  static async listProjects({ page = 1, userId }: ListProjectsDto) {
    const authData = getAuthDataOrThrow();

    if (!userId || authData.userID !== userId) {
      hasPermissionTo(authData, "admin", platformEntity);
    }

    const { data, total } = await projectService.findMany(authData.tenantId, {
      page,
      userId,
    });

    const response = { data, total, page };
    return paginatedResponse<ProjectResponseDto>(response);
  }

  @ApiPermission(projectEntity, "create")
  static async createProject(data: CreateProjectDto) {
    const authData = getAuthDataOrThrow();

    const project = await projectService.create(authData.tenantId, data);

    return singleResponse<ProjectResponseDto>({ data: project });
  }

  @ApiPermission(projectEntity, "read")
  static async getProjectById({ id }: ProjectByIdDto) {
    const authData = getAuthDataOrThrow();

    checkProjectAccess(id);

    const data = await projectService.findById(authData.tenantId, id);
    if (!data) {
      throw APIError.notFound("Project not found");
    }

    return singleResponse<ProjectResponseDto>({ data });
  }

  @ApiPermission(projectEntity, "update")
  static async updateProject(project: UpdateProjectDto) {
    const authData = getAuthDataOrThrow();

    checkProjectAccess(project.id);

    const data = await projectService.update(
      authData.tenantId,
      project.id,
      project,
    );
    if (!data) {
      throw APIError.notFound("Project not found");
    }

    return singleResponse<ProjectResponseDto>({ data });
  }

  @ApiPermission(projectEntity, "delete")
  static async deleteProject({ id }: ProjectByIdDto) {
    const authData = getAuthDataOrThrow();

    checkProjectAccess(id);

    const data = await projectService.delete(authData.tenantId, id);
    if (!data) {
      throw APIError.notFound("Project not found");
    }

    return noContentResponse();
  }

  @ApiPermission(projectEntity, "add")
  static async addUserToTenant(data: UserProjectDto) {
    checkTenantAccess(data.tenantId);

    const membership = await projectService.addUser(data.tenantId, data);

    return singleResponse({ data: membership });
  }

  @ApiPermission(projectEntity, "remove")
  static async removeUserFromTenant(data: UserProjectDto) {
    checkTenantAccess(data.tenantId);

    await projectService.removeUser(data.tenantId, data);
    return singleResponse({ data: { success: true } });
  }
}
