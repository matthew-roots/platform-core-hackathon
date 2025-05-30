import { Query } from "encore.dev/api";
import { Max, Min } from "encore.dev/validate";

export interface ListPermissionsDto {
  scope?: Query<string>;
  page?: Query<number & (Min<1> & Max<100>)>;
}
