import { Header } from "encore.dev/api";
import { MatchesRegexp } from "encore.dev/validate";
import { organizationId } from "@roots-ai/platform-types/base-models";
import { IsUUID } from "@/types/validations";

export interface AuthenticateWithTokenDto {
  authorization: Header<"Authorization"> & MatchesRegexp<"^Bearer .+$">;
  organizationId: organizationId & IsUUID;
}
