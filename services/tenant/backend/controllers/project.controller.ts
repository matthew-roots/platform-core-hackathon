import { APIError } from "encore.dev/api";
import {
  platformEntity,
  projectEntity,
} from "@/libraries/permissions/entities";
import { ApiPermission } from "@/libraries/permissions/decorator";
import { hasPermissionTo } from "@/libraries/permissions/has-permission-to";
import {
  getAuthDataOrThrow,
  singleResponse,
  paginatedResponse,
  checkTenantAccess,
  checkProjectAccess,
  noContentResponse,
} from "@/libraries/utils/utils";
import { projectService } from "@/services/tenant/backend/services/project.service";
import { CreateProjectDto } from "@/services/tenant/backend/dto/create-project.dto";
import { ListProjectsDto } from "@/services/tenant/backend/dto/list-projects.dto";
import { UpdateProjectDto } from "@/services/tenant/backend/dto/update-project.dto";
import { ProjectByIdDto } from "@/services/tenant/backend/dto/project-by-id.dto";
import { UserProjectDto } from "@/services/tenant/backend/dto/user-project.dto";
import { ProjectResponseDto } from "@/services/tenant/backend/dto/project-response.dto";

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

    return singleResponse<ProjectResponseDto>({ data });
  }

  @ApiPermission(projectEntity, "delete")
  static async deleteProject({ id }: ProjectByIdDto) {
    const authData = getAuthDataOrThrow();

    checkProjectAccess(id);

    await projectService.delete(authData.tenantId, id);

    return noContentResponse();
  }

  @ApiPermission(projectEntity, "add")
  static async addUserToProject(data: UserProjectDto) {
    checkTenantAccess(data.tenantId);

    const membership = await projectService.addUser(data.tenantId, data);

    return singleResponse({ data: membership });
  }

  @ApiPermission(projectEntity, "remove")
  static async removeUserFromProject(data: UserProjectDto) {
    checkTenantAccess(data.tenantId);

    await projectService.removeUser(data.tenantId, data);
    return singleResponse({ data: { success: true } });
  }
}
