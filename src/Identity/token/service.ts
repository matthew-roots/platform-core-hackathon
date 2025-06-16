import { APIError } from "encore.dev/api";
import log from "encore.dev/log";
import { Identity, Permissions, Tenant } from "~encore/clients";

import { SubjectType } from "@/Identity/models";
import type { AuthData, Token, TokenAuthData } from "@/Identity/models";
import type { JwtPayload } from "@/Identity/token/interfaces";
import {
  authDataToAccessToken,
  decodeAccessToken,
  signToken,
  getClaimsFromTokenPayload,
  getTokenType,
  verifyAndDecodeToken,
} from "@/Identity/token/utils";
import { combinePermissions } from "../../Permissions/permission/utils";

export function getAccessTokenFromAuthData(authData: AuthData): string {
  const token = authDataToAccessToken(authData);
  return signToken(token);
}

export async function getAuthDataFromToken(
  token: string,
  tenantId: string,
): Promise<AuthData> {
  const payload = await verifyAndDecodeToken(token);
  const tokenType = getTokenType(payload);

  switch (tokenType) {
    case "access":
      return getAuthDataFromAccessToken(payload);
    case "user":
      return getAuthDataFromUserToken(payload, tenantId);
    default:
      throw APIError.unauthenticated("Not implemented");
  }
}

export function getAuthDataFromAccessToken(
  token: JwtPayload | string,
): TokenAuthData {
  let claims: Token;

  if (typeof token === "string") {
    claims = decodeAccessToken(token);
  } else {
    claims = token as Token;
  }

  const [userType, userID] = claims.sub.split(":");

  return {
    userID,
    userType: userType as SubjectType,
    tenantId: claims.tid,
    projectIds: claims.pids,
    permissions: claims.scp,
    expires: new Date(claims.exp * 1000),
    audience: claims.aud,
  } as TokenAuthData;
}

async function getAuthDataFromUserToken(
  payload: JwtPayload,
  tenantId: string,
): Promise<AuthData> {
  const claims = await getClaimsFromTokenPayload(payload);
  const { subject } = claims;

  if (!subject) {
    throw APIError.unauthenticated("Token missing oid claim");
  }

  const {
    data: { userId },
  } = await Identity.getUserIdentityByProviderUserId({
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
      Permissions.listRoles({ userId }, { authData }),
      Permissions.listPermissions({ userId }, { authData }),
      Tenant.listProjects({ userId }, { authData }),
    ]);

  authData.permissions = combinePermissions(permissions, roles);
  authData.projectIds = projects.map((p) => p.id);

  return authData;
}
