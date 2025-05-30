import { Max, Min } from "encore.dev/validate";
import { IsUUID } from "@/_shared/validations";

export interface ListRolesDto {
  page?: number & (Min<1> & Max<100>);
}
