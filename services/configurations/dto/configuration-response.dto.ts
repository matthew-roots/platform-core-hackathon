import type { tenantId } from "@roots-ai/platform-types/base-models";

export interface ConfigurationResponseDto {
  id: string;
  tenantId: tenantId;
  projectId: string;
  name: string;
  environmentId: string;
  description: string | null; // Match Prisma type
  value: Record<string, any>; // Parsed JSON object
  createdAt: Date;
  updatedAt: Date | null; // Match Prisma type
}
