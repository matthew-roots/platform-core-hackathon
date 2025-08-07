import { CreateProjectDto } from "@/tenant/dto/create-project.dto";
import { ProjectByIdDto } from "@/tenant/dto/project-by-id.dto";

export type UpdateProjectDto = ProjectByIdDto & CreateProjectDto;
