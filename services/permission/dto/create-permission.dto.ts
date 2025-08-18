import { MatchesRegexp } from "encore.dev/validate";

export interface CreatePermissionDto {
  scope: string & MatchesRegexp<"^[a-z-]+$">;
  action: string & MatchesRegexp<"^[a-z-]+$">;
}
