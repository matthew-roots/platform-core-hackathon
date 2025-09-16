import { BaseModel } from "@roots-ai/platform-types/base-models";
import type { VariableScope } from "./variable-scope.dto";

export interface VariableResponseDto extends BaseModel {
  id: string;
  scope: VariableScope;
  key: string;
  workspaceId?: string;
  projectId?: string;
  flowId?: string;
  success: boolean;
  version: number;
}
