import { Query } from "encore.dev/api";
import { Min, Max } from "encore.dev/validate";
import { IsUUID } from "@/types/validations";
import type { VariableScope } from "./variable-scope.dto";

export interface ListVariablesRequestDto {
  environmentId: string & IsUUID;
  scope?: Query<VariableScope>;
  includeSecrets?: Query<boolean>;
  page?: Query<number & (Min<1> & Max<100>)>; // Standard page parameter following platform conventions
}
