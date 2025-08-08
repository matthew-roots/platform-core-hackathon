import { Query } from "encore.dev/api";
import { IsUUID } from "@roots-ai/platform-types/validations";
import { ListDto } from "@roots-ai/platform-types/service-interfaces";

export interface ListPermissionsDto extends ListDto {
  scope?: Query<string>;
  apiKeyId?: Query<string & IsUUID>;
  userId?: Query<string & IsUUID>;
}
