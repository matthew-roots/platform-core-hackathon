import { Query } from "encore.dev/api";
import { ListDto } from "@roots-ai/platform-types/service-interfaces";
import { IsUUID } from "@roots-ai/platform-types/validations";

export interface ListSchedulesDto extends ListDto {
  flowId?: Query<string & IsUUID>;
  isActive?: Query<boolean>;
}
