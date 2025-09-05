import { Header } from "encore.dev/api";
import { MatchesRegexp } from "encore.dev/validate";

export interface AuthParams {
  authorization?: Header<"Authorization"> & MatchesRegexp<"^Bearer .+$">;
  apiKey?: Header<"X-API-Key">;
}
