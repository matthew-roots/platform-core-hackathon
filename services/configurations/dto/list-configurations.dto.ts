import { Query } from "encore.dev/api";
import { Max, Min, MaxLen } from "encore.dev/validate";
import { IsUUID } from "@/types/validations";

export interface ListConfigurationsDto {
  page?: Query<number & (Min<1> & Max<100>)>;
  projectId?: Query<string & IsUUID>;
  environment?: Query<string & MaxLen<50>>;
}
