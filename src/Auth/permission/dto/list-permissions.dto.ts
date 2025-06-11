import { Max, Min } from "encore.dev/validate";
import { Query } from "encore.dev/api";
import { IsUUID } from "@/_shared/validations";
import { ListDto } from "@/_shared/service-interfaces";

export interface ListPermissionsDto extends ListDto {
  scope?: Query<string>;
  apiKeyId?: Query<string & IsUUID>;
  userId?: Query<string & IsUUID>;
}
