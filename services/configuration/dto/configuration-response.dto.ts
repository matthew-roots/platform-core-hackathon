import type { organizationId } from "@roots-ai/platform-types/base-models";
import { IsUUID } from "@/types/validations";

export interface ConfigurationResponseDto {
  id: string & IsUUID;
  organizationId: organizationId & IsUUID;
  projectId: string & IsUUID;
  name: string;
  environmentId: string & IsUUID;
  description: string | null; // Match Prisma type
  value: Record<string, any>; // Parsed JSON object
  createdAt: Date;
  updatedAt: Date | null; // Match Prisma type
}
