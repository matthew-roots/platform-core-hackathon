import { Query } from "encore.dev/api";
import { IsUUID } from "@/types/validations";
import { ListDto } from "@/types/service-interfaces";

export interface ListConfigurationsDto extends ListDto {
  projectId?: Query<string & IsUUID>;
  environmentId?: Query<string & IsUUID>;
}
