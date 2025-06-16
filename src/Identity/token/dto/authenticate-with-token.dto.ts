import { Header } from "encore.dev/api";
import { MatchesRegexp } from "encore.dev/validate";
import { tenantId } from "@/_shared/base-models";
import { IsUUID } from "@/_shared/validations";

export interface AuthenticateWithTokenDto {
  authorization: Header<"Authorization"> & MatchesRegexp<"^Bearer .+$">;
  tenantId: tenantId & IsUUID;
}
