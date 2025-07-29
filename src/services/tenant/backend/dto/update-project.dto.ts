import { CreateProjectDto } from "@/services/tenant/backend/dto/create-project.dto";
import { ProjectByIdDto } from "@/services/tenant/backend/dto/project-by-id.dto";

export type UpdateProjectDto = ProjectByIdDto & CreateProjectDto;
