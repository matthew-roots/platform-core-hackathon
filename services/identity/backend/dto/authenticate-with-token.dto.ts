import { Header } from "encore.dev/api";
import { MatchesRegexp } from "encore.dev/validate";
import { tenantId } from "@/types/base-models";
import { IsUUID } from "@/types/validations";

export interface AuthenticateWithTokenDto {
  authorization: Header<"Authorization"> & MatchesRegexp<"^Bearer .+$">;
  tenantId: tenantId & IsUUID;
}
