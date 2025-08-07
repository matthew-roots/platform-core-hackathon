import { Query } from "encore.dev/api";
import { ListDto } from "@roots-ai/platform-types/service-interfaces";
import { IsUUID } from "@roots-ai/platform-types/validations";

export interface ListRolesDto extends ListDto {
  apiKeyId?: Query<string & IsUUID>;
  userId?: Query<string & IsUUID>;
  tenantId?: Query<string & IsUUID>;
}
