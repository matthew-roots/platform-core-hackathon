// import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import {
  identity as Identity,
  permissions as Permissions,
  tenant as Tenant,
} from "~encore/clients";
import type { AuthData, TokenAuthData } from "@roots-ai/platform-types/auth";
import { SubjectType } from "@roots-ai/platform-types/subject";
import type { Token } from "@roots-ai/platform-types/token";
import type { TokenService } from "@/identity/backend/types/token.interfaces";
import {
  authDataToAccessToken,
  decodeAccessToken,
  signToken,
  getClaimsFromTokenPayload,
  getTokenType,
  verifyAndDecodeToken,
} from "@/identity/backend/utils/token.utils";
import { combinePermissions } from "@/permissions/backend/utils/permission.utils";

export const tokenService: TokenService = {
  getAccessTokenFromAuthData: (authData) => {
    const token = authDataToAccessToken(authData);
    return signToken(token);
  },

  getAuthDataFromToken: async (token, tenantId) => {
    const payload = await verifyAndDecodeToken(token);
    const tokenType = getTokenType(payload);

    switch (tokenType) {
      case "access":
        return tokenService.getAuthDataFromAccessToken(payload);
      case "user":
        return tokenService.getAuthDataFromUserToken(payload, tenantId);
      default:
        throw APIError.unauthenticated("Not implemented");
    }
  },

  getAuthDataFromAccessToken: (token) => {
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
  },

  getAuthDataFromUserToken: async (payload, tenantId) => {
    const claims = await getClaimsFromTokenPayload(payload);
    const { subject } = claims;

    if (!subject) {
      throw APIError.unauthenticated("Token missing oid claim");
    }

    const {
      data: { userId },
    } = await Identity.getUserIdentityByProviderUserId({
      userId: subject,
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
  },
};
