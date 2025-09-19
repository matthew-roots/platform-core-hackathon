import { IsUUID } from "@/types/validations";
import { Query } from "encore.dev/api";
import { Max, Min } from "encore.dev/validate";

export interface ListOrganizationsDto {
  userId?: Query<string & IsUUID>;
  page?: Query<number & (Min<1> & Max<100>)>;
}
