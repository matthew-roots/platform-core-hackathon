import { Max, Min } from "encore.dev/validate";

export interface ListApiKeysDto {
  page?: number & (Min<1> & Max<100>);
  includePermissions?: boolean;
}
