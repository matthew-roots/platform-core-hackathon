import { IsUUID } from "@/types/validations";

export interface RunFlowDto {
  id: string & IsUUID;
  configurationId?: string & IsUUID;
  variables?: Record<string, any>;
}

export interface RunFlowBodyDto {
  configurationId?: string & IsUUID;
  variables?: Record<string, any>;
}
