import { IsUUID } from "@/types/validations";
import { ResolvedVariableDto } from "./resolved-variable.dto";

export interface ResolveVariablesResponseDto {
  environmentId: string & IsUUID;
  resolved: Record<string, ResolvedVariableDto>; // { "API_TOKEN": "plain" }
  precedence: string[]; // ["flow","project","workspace"]
}
