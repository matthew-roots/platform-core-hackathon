import { Query } from "encore.dev/api";
import { ListDto } from "@/types/service-interfaces";
import { IsUUID } from "@/types/validations";

export interface ListRolesDto extends ListDto {
  apiKeyId?: Query<string & IsUUID>;
  userId?: Query<string & IsUUID>;
  organizationId?: Query<string & IsUUID>;
}
