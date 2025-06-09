import { Max, Min } from "encore.dev/validate";
import { ListDto } from "@/_shared/service-interfaces";

export interface ListApiKeysDto extends ListDto {
  // page property is already defined in ListDto with the correct Query type
}
