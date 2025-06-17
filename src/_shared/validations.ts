import { MatchesRegexp } from "encore.dev/validate";

export type IsUUID =
  MatchesRegexp<"^[0-9a-f]{8}-[0-9a-f]{4}-[0-7][0-9a-f]{3}-[089ab][0-9a-f]{3}-[0-9a-f]{12}$">;
