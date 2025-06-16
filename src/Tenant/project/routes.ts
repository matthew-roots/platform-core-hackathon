import { api } from "encore.dev/api";
import { ProjectController } from "@/Tenant/project/controller";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@/_shared/responses";
import type { ListProjectsDto } from "@/Tenant/project/dto/list-projects.dto";
import type { CreateProjectDto } from "@/Tenant/project/dto/create-project.dto";
import type { ProjectByIdDto } from "@/Tenant/project/dto/project-by-id.dto";
import type { UpdateProjectDto } from "@/Tenant/project/dto/update-project.dto";
import type { ProjectResponseDto } from "@/Tenant/project/dto/project-response.dto";

export const listProjects = api<
  ListProjectsDto,
  PaginatedListResponse<ProjectResponseDto>
>(
  { auth: true, expose: true, method: "GET", path: "/projects" },
  async (params) => {
    return ProjectController.listProjects(params);
  },
);

export const createProject = api<
  CreateProjectDto,
  SingleResponse<ProjectResponseDto>
>(
  { auth: true, expose: true, method: "POST", path: "/projects" },
  async (params) => {
    return ProjectController.createProject(params);
  },
);

export const getProjectById = api<
  ProjectByIdDto,
  SingleResponse<ProjectResponseDto>
>(
  { auth: true, expose: true, method: "GET", path: "/projects/:id" },
  async (params) => {
    return ProjectController.getProjectById(params);
  },
);

export const updateProject = api<
  UpdateProjectDto,
  SingleResponse<ProjectResponseDto>
>(
  { auth: true, expose: true, method: "PATCH", path: "/projects/:id" },
  async (params) => {
    return ProjectController.updateProject(params);
  },
);

export const deleteProject = api<ProjectByIdDto, NoContentResponse>(
  { auth: true, expose: true, method: "DELETE", path: "/projects/:id" },
  async (params) => {
    return ProjectController.deleteProject(params);
  },
);
