import { CreateProjectDto } from "@/Tenant/project/dto/create-project.dto";
import { ProjectByIdDto } from "@/Tenant/project/dto/project-by-id.dto";

export type MutateProjectDto = ProjectByIdDto & CreateProjectDto;
