import { Query } from "encore.dev/api";
import { Max, Min } from "encore.dev/validate";
import { IsUUID } from "@roots-ai/platform-types/validations";

export interface ListProjectsDto {
  page?: Query<number & (Min<1> & Max<100>)>;
  userId?: Query<string & IsUUID>;
}
