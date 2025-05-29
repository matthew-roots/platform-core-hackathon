import { CreateProjectDto } from "./create-project.dto";
import { ProjectByIdDto } from "./project-by-id.dto";

export type MutateProjectDto = ProjectByIdDto & CreateProjectDto;
