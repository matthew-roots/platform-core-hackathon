import { Query } from "encore.dev/api";
import { Max, Min } from "encore.dev/validate";

export interface ListTenantsDto {
  page?: Query<number & (Min<1> & Max<100>)>;
}
