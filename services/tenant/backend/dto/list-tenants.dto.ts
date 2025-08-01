import { IsUUID } from "@roots-ai/platform-types/validations";
import { Query } from "encore.dev/api";
import { Max, Min } from "encore.dev/validate";

export interface ListTenantsDto {
  userId?: Query<string & IsUUID>;
  page?: Query<number & (Min<1> & Max<100>)>;
}
