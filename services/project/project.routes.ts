import { api } from "encore.dev/api";
import { ProjectController } from "./project.controller";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@roots-ai/platform-types/responses";
import type { ListProjectsDto } from "./dto/list-projects.dto";
import type { CreateProjectDto } from "./dto/create-project.dto";
import type { ProjectByIdDto } from "./dto/project-by-id.dto";
import type { UpdateProjectDto } from "./dto/update-project.dto";
import type { ProjectResponseDto } from "./dto/project-response.dto";
import type { UserProjectDto } from "./dto/user-project.dto";

export const listProjects = api<
  ListProjectsDto,
  PaginatedListResponse<ProjectResponseDto>
>(
  { auth: true, expose: true, method: "GET", path: "/projects" },
  ProjectController.listProjects,
);

export const createProject = api<
  CreateProjectDto,
  SingleResponse<ProjectResponseDto>
>(
  { auth: true, expose: true, method: "POST", path: "/projects" },
  ProjectController.createProject,
);

export const getProjectById = api<
  ProjectByIdDto,
  SingleResponse<ProjectResponseDto>
>(
  { auth: true, expose: true, method: "GET", path: "/projects/:id" },
  ProjectController.getProjectById,
);

export const updateProject = api<
  UpdateProjectDto,
  SingleResponse<ProjectResponseDto>
>(
  { auth: true, expose: true, method: "PATCH", path: "/projects/:id" },
  ProjectController.updateProject,
);

export const deleteProject = api<ProjectByIdDto, NoContentResponse>(
  { auth: true, expose: true, method: "DELETE", path: "/projects/:id" },
  ProjectController.deleteProject,
);

export const addUserToProject = api<UserProjectDto, SingleResponse<boolean>>(
  { auth: true, expose: true, method: "POST", path: "/projects/users" },
  ProjectController.addUserToProject,
);

export const removeUserFromProject = api<
  UserProjectDto,
  SingleResponse<{ success: boolean }>
>(
  { auth: true, expose: true, method: "DELETE", path: "/projects/users" },
  ProjectController.removeUserFromProject,
);
