import { MaxLen, MinLen } from "encore.dev/validate";

export interface UpdateEnvironmentRequestDto {
  name?: string & (MinLen<1> & MaxLen<100>);
  description?: string & MaxLen<500>;
}
