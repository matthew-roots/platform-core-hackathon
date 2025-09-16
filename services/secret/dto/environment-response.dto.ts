import { BaseModel } from "@roots-ai/platform-types/base-models";

export interface EnvironmentResponseDto extends BaseModel {
  id: string;
  name: string;
  description?: string;
}
