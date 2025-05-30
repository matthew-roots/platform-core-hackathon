import { Query } from "encore.dev/api";
import { IsUUID } from "@/_shared/validations";

export interface ApiKeyByIdDto {
  id: string & IsUUID;
  includePermissions?: Query<boolean>;
}
