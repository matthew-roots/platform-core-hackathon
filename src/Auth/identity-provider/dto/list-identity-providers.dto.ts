import { Max, Min } from "encore.dev/validate";

export interface ListIdentityProvidersDto {
  page?: number & (Min<1> & Max<100>);
}
