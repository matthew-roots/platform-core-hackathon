import { Algorithm } from "@node-rs/jsonwebtoken";
import type { AuthData, TokenAuthData } from "@roots-ai/platform-types/auth";

export interface AcceptedIssuer {
  issuer: string;
  algorithms: Algorithm[];
  audience: string;
  jwksUri: string;
  tokenType: TokenType;
}

// standard claims https://datatracker.ietf.org/doc/html/rfc7519#section-4.1
export interface JwtPayload {
  [key: string]: any;
  iss?: string | undefined;
  sub?: string | undefined;
  aud?: string | string[] | undefined;
  exp?: number | undefined;
  nbf?: number | undefined;
  iat?: number | undefined;
  jti?: string | undefined;
}

export interface TokenService {
  getAccessTokenFromAuthData: (authData: AuthData) => string;
  getAuthDataFromToken: (
    token: string,
    organizationId: string,
  ) => Promise<AuthData>;
  getAuthDataFromAccessToken: (token: JwtPayload | string) => TokenAuthData;
  getAuthDataFromUserToken: (
    payload: JwtPayload,
    organizationId: string,
  ) => Promise<AuthData>;
}

export type TokenType = "access" | "user" | "app";

// Interface for verified token data
export interface TokenClaims {
  subject: string;
  audience: string | string[] | undefined;
  expires: number | undefined;
  oid?: string;
  appid?: string;
}
