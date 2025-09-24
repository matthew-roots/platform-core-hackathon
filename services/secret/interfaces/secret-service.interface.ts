import type { PaginatedListResponse } from "@roots-ai/platform-types/responses";
import type { EnvironmentResponseDto } from "../dto/environment-response.dto";
import type { VariableResponseDto } from "../dto/variable-response.dto";
import type { CreateEnvironmentRequestDto } from "../dto/create-environment.dto";
import type { UpdateEnvironmentRequestDto } from "../dto/update-environment.dto";
import type { ListEnvironmentsRequestDto } from "../dto/list-environments.dto";
import type { UpsertVariableRequestDto } from "../dto/upsert-variable.dto";
import type { ListVariablesRequestDto } from "../dto/list-variables.dto";
import type { ResolveVariablesResponseDto } from "../dto/resolve-variables-response.dto";

export interface SecretService {
  // Environment operations
  createEnvironment(
    req: CreateEnvironmentRequestDto,
  ): Promise<{ success: boolean; environmentId: string }>;
  listEnvironments(
    req: ListEnvironmentsRequestDto,
  ): Promise<PaginatedListResponse<EnvironmentResponseDto>>;
  getEnvironment(environmentId: string): Promise<EnvironmentResponseDto>;
  updateEnvironment(
    environmentId: string,
    req: UpdateEnvironmentRequestDto,
  ): Promise<EnvironmentResponseDto>;
  deleteEnvironment(environmentId: string): Promise<void>;

  // Variable operations
  upsertVariable(req: UpsertVariableRequestDto): Promise<VariableResponseDto>;
  listVariables(
    req: ListVariablesRequestDto,
  ): Promise<PaginatedListResponse<VariableResponseDto>>;

  // Custom resolve operation (preserving special functionality)
  resolveVariables(req: {
    environmentId: string;
    workspaceId?: string;
    projectId?: string;
    flowId?: string;
  }): Promise<ResolveVariablesResponseDto>;
}
