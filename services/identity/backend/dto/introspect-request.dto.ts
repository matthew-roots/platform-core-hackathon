import { Header } from "encore.dev/api";
import { MatchesRegexp } from "encore.dev/validate";

export interface IntrospectRequestDto {
  authorization: Header<"Authorization"> & MatchesRegexp<"^Bearer .+$">;
}
