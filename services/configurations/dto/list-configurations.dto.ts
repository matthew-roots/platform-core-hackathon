import { Query } from "encore.dev/api";
import { Max, Min } from "encore.dev/validate";
import { IsUUID } from "@/types/validations";

export interface ListConfigurationsDto {
  page?: Query<number & (Min<1> & Max<100>)>;
  projectId?: Query<string & IsUUID>;
  environmentId?: Query<string & IsUUID>;
}
