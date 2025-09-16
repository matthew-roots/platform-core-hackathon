import { Query } from "encore.dev/api";
import { Min, Max } from "encore.dev/validate";

export interface ListEnvironmentsRequestDto {
  page?: Query<number & (Min<1> & Max<100>)>; // Standard page parameter following platform conventions
}
