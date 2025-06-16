import { Query } from "encore.dev/api";
import { Max, Min } from "encore.dev/validate";
import { ListDto } from "@/_shared/service-interfaces";
import { IsUUID } from "@/_shared/validations";

export interface ListRolesDto extends ListDto {
  apiKeyId?: Query<string & IsUUID>;
  userId?: Query<string & IsUUID>;
  tenantId?: Query<string & IsUUID>;
}
