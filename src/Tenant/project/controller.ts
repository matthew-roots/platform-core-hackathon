import { api, APIError } from "encore.dev/api";
import { projectEntity } from "@/_shared/entities";
import { hasPermissionTo } from "@/_shared/has-permission-to";
import {
  getAuthDataOrThrow,
  singleResponse,
  paginatedResponse,
} from "@/_shared/utils";
import type {
  SingleResponse,
  PaginatedListResponse,
} from "@/_shared/responses";
import type { Project } from "@/Tenant/models";
import { ProjectService } from "@/Tenant/project/service";
import { CreateProjectDto } from "@/Tenant/project/dto/create-project.dto";
import { ListProjectsDto } from "@/Tenant/project/dto/list-projects.dto";
import { MutateProjectDto } from "@/Tenant/project/dto/mutate-project.dto";
import { ProjectByIdDto } from "@/Tenant/project/dto/project-by-id.dto";

export const listProjects = api<
  ListProjectsDto,
  PaginatedListResponse<Project>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/project",
    tags: ["paginated"],
  },
  async ({ page = 1 }) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "list", projectEntity);

    const { data, total } = await ProjectService.findMany(authData.tenantId, {
      page,
    });

    const response = { data, total, page };
    return paginatedResponse<Project>(response);
  },
);

export const createProject = api<CreateProjectDto, SingleResponse<Project>>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/project",
  },
  async (project) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "create", projectEntity);

    if (project.tenantId !== authData.tenantId) {
      throw APIError.permissionDenied(
        "You are not allowed to access this tenant",
      );
    }

    const data = await ProjectService.create(authData.tenantId, project);

    return singleResponse<Project>({ data });
  },
);

export const getProjectById = api<ProjectByIdDto, SingleResponse<Project>>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/project/:id",
  },
  async ({ id }) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "update", projectEntity);

    if (!authData.projectIds.includes(id)) {
      throw APIError.permissionDenied(
        "You are not allowed to access this project",
      );
    }

    const data = await ProjectService.findById(authData.tenantId, id);
    if (!data) {
      throw APIError.notFound("Project not found");
    }

    return singleResponse<Project>({ data });
  },
);

export const updateProject = api<MutateProjectDto, SingleResponse<Project>>(
  {
    auth: true,
    expose: true,
    method: "PATCH",
    path: "/project/:id",
  },
  async (project) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "update", projectEntity);

    if (project.tenantId !== authData.tenantId) {
      throw APIError.permissionDenied(
        "You are not allowed to access this tenant",
      );
    }

    if (!authData.projectIds.includes(project.id)) {
      throw APIError.permissionDenied(
        "You are not allowed to access this project",
      );
    }

    const data = await ProjectService.update(
      authData.tenantId,
      project.id,
      project,
    );
    if (!data) {
      throw APIError.notFound("Project not found");
    }

    return singleResponse<Project>({ data });
  },
);

export const deleteProject = api<ProjectByIdDto, SingleResponse<Project>>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/project/:id",
  },
  async ({ id }) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "update", projectEntity);

    if (!authData.projectIds.includes(id)) {
      throw APIError.permissionDenied(
        "You are not allowed to access this project",
      );
    }

    const data = await ProjectService.delete(authData.tenantId, id);
    if (!data) {
      throw APIError.notFound("Project not found");
    }

    return singleResponse<Project>({ data });
  },
);
