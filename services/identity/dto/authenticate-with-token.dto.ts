import { Header } from "encore.dev/api";
import { MatchesRegexp } from "encore.dev/validate";
import { tenantId } from "@roots-ai/platform-types/base-models";
import { IsUUID } from "@roots-ai/platform-types/validations";

export interface AuthenticateWithTokenDto {
  authorization: Header<"Authorization"> & MatchesRegexp<"^Bearer .+$">;
  tenantId: tenantId & IsUUID;
}
