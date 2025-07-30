import { CreateProjectDto } from "@/tenant/backend/dto/create-project.dto";
import { ProjectByIdDto } from "@/tenant/backend/dto/project-by-id.dto";

export type UpdateProjectDto = ProjectByIdDto & CreateProjectDto;
