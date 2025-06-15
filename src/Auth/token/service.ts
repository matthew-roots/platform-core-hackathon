import { signSync } from "@node-rs/jsonwebtoken";
import { APIError } from "encore.dev/api";
import { secret } from "encore.dev/config";
import log from "encore.dev/log";
import { Auth, Tenant } from "~encore/clients";

import { SubjectType } from "@/Auth/models";
import type { AuthData, Token, TokenAuthData } from "@/Auth/models";
import type { TokenClaims } from "@/Auth/token/interfaces";
import {
  authDataToAccessToken,
  decodeAuthToken,
  generateToken,
  getClaimsFromIdentityToken,
  tokenVerificationConfig,
} from "@/Auth/token/utils";
import { combinePermissions, toPermissionKey } from "../permission/utils";

export function getTokenFromAuthData(authData: AuthData): string {
  const token = authDataToAccessToken(authData);
  return generateToken(token);
}

export function getAuthDataFromAccessToken(token: string): TokenAuthData {
  const claims = decodeAuthToken(token);

  const [userType, userID] = claims.sub.split(":");

  return {
    userID,
    userType: userType as SubjectType,
    tenantId: claims.tid,
    projectIds: claims.pids,
    permissions: claims.scp,
    expires: new Date(claims.exp * 1000),
    audience: claims.aud,
  };
}

export async function getAuthDataFromIdentityToken(
  token: string,
  tenantId: string,
): Promise<AuthData> {
  const claims = await getClaimsFromIdentityToken(
    token,
    tokenVerificationConfig,
  );

  if (claims.tokenType == "user") {
    return getAuthDataFromUserToken(claims, tenantId);
  }

  throw APIError.unauthenticated("Not implemented");
}

async function getAuthDataFromUserToken(
  claims: TokenClaims,
  tenantId: string,
): Promise<AuthData> {
  const { subject } = claims;

  if (!subject) {
    throw APIError.unauthenticated("Token missing oid claim");
  }

  const {
    data: { userId },
  } = await Auth.getUserIdentityByProviderUserId({
    id: subject,
  });

  const authData: AuthData = {
    userID: userId,
    userType: SubjectType.User,
    tenantId: tenantId,
    projectIds: [],
    permissions: [],
  };

  const [{ data: roles }, { data: permissions }, { data: projects }] =
    await Promise.all([
      Auth.listRoles({ userId }, { authData }),
      Auth.listPermissions({ userId }, { authData }),
      Tenant.listProjects({ userId }, { authData }),
    ]);

  authData.permissions = combinePermissions(permissions, roles);
  authData.projectIds = projects.map((p) => p.id);

  return authData;
}
