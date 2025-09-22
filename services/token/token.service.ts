// import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import {
  permission as Permission,
  project as Project,
  role as Role,
  user_identity as UserIdentity,
} from "~encore/clients";
import type { AuthData, TokenAuthData } from "@roots-ai/platform-types/auth";
import { SubjectType } from "@roots-ai/platform-types/subject";
import type { Token } from "@roots-ai/platform-types/token";
import type { TokenService } from "@/token/token.interfaces";
import {
  authDataToAccessToken,
  decodeAccessToken,
  signToken,
  getClaimsFromTokenPayload,
  getTokenType,
  verifyAndDecodeToken,
} from "@/token/token.utils";
import { combinePermissions } from "@/permission/permission.utils";

export const tokenService: TokenService = {
  getAccessTokenFromAuthData: (authData) => {
    const token = authDataToAccessToken(authData);
    return signToken(token);
  },

  getAuthDataFromToken: async (token, organizationId) => {
    const payload = await verifyAndDecodeToken(token);
    const tokenType = getTokenType(payload);

    switch (tokenType) {
      case "access":
        return tokenService.getAuthDataFromAccessToken(payload);
      case "user":
        return tokenService.getAuthDataFromUserToken(payload, organizationId);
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
      organizationId: claims.tid,
      projectIds: claims.pids,
      permissions: claims.scp,
      expires: new Date(claims.exp * 1000),
      audience: claims.aud,
    } as TokenAuthData;
  },

  getAuthDataFromUserToken: async (payload, organizationId) => {
    const claims = await getClaimsFromTokenPayload(payload);
    const { subject } = claims;

    if (!subject) {
      throw APIError.unauthenticated("Token missing oid claim");
    }

    const {
      data: { userId },
    } = await UserIdentity.getUserIdentityByProviderUserId({
      userId: subject,
    });

    const authData: AuthData = {
      userID: userId,
      userType: SubjectType.User,
      organizationId: organizationId,
      projectIds: [],
      permissions: [],
    };

    const [{ data: roles }, { data: permissions }, { data: projects }] =
      await Promise.all([
        Role.listRoles({ userId }, { authData }),
        Permission.listPermissions({ userId }, { authData }),
        Project.listProjects({ userId }, { authData }),
      ]);

    authData.permissions = combinePermissions(permissions, roles);
    authData.projectIds = projects.map((p) => p.id);

    return authData;
  },
};
