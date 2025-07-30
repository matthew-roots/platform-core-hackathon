import {
  platformEntity,
  projectEntity,
} from "@roots-ai/platform-libraries/permissions/entities";
import { ApiPermission } from "@roots-ai/platform-libraries/permissions/decorator";
import { hasPermissionTo } from "@roots-ai/platform-libraries/permissions/has-permission-to";
import {
  singleResponse,
  paginatedResponse,
  noContentResponse,
} from "@roots-ai/platform-libraries/utils/utils";
import {
  getAuthDataOrThrow,
  checkProjectAccess,
  checkTenantAccess,
} from "@/auth/backend/utils/check-access";
import { projectService } from "@/tenant/backend/services/project.service";
import { CreateProjectDto } from "@/tenant/backend/dto/create-project.dto";
import { ListProjectsDto } from "@/tenant/backend/dto/list-projects.dto";
import { UpdateProjectDto } from "@/tenant/backend/dto/update-project.dto";
import { ProjectByIdDto } from "@/tenant/backend/dto/project-by-id.dto";
import { UserProjectDto } from "@/tenant/backend/dto/user-project.dto";
import { ProjectResponseDto } from "@/tenant/backend/dto/project-response.dto";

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
