import { APIError } from "encore.dev/api";
import { projectEntity } from "@/_shared/entities";
import { ApiPermission } from "@/_shared/permissions/decorator";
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
import { MutateProjectDto } from "@/Tenant/project/dto/mutate-project.dto";
import { ProjectByIdDto } from "@/Tenant/project/dto/project-by-id.dto";
import { UserProjectDto } from "@/Tenant/project/dto/user-project.dto";
import { ProjectResponseDto } from "./dto/project-response.dto";

export class ProjectController {
  @ApiPermission(projectEntity, "list")
  static async listProjects({ page = 1, userId }: ListProjectsDto) {
    const authData = getAuthDataOrThrow();

    const { data, total } = await projectService.findMany(authData.tenantId, {
      page,
      userId,
    });

    const response = { data, total, page };
    return paginatedResponse<ProjectResponseDto>(response);
  }

  @ApiPermission(projectEntity, "create")
  static async createProject(data: CreateProjectDto) {
    checkTenantAccess(data.tenantId);

    const project = await projectService.create(data.tenantId, data);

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
  static async updateProject(project: MutateProjectDto) {
    const authData = getAuthDataOrThrow();

    checkTenantAccess(project.tenantId);
    checkProjectAccess(project.id);

    const data = await projectService.update(
      project.tenantId,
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
