import { APIError } from "encore.dev/api";
import { singleResponse, noContentResponse } from "@/libraries/utils/utils";
import { tokenService } from "@/services/identity/backend/services/token.service";
import { getAuthDataFromApiKey } from "@/services/identity/backend/services/api-key.service";
import { type AuthData } from "@/services/identity/backend/models/models";
// import type { RefreshTokenDto } from "@/Identity/token/dto/refresh-token.dto";
import type { AuthenticateRequestDto } from "@/services/identity/backend/dto/authenticate-request.dto";
import { IntrospectRequestDto } from "@/services/identity/backend/dto/introspect-request.dto";

export class TokenController {
  static async authenticate({
    token,
    tenantId,
    apiKey,
  }: AuthenticateRequestDto) {
    let authData: AuthData;

    // Authenticate with identity token provided by SSO or Managed Identity
    if (token) {
      if (!tenantId) {
        throw APIError.failedPrecondition("Missing tenantId");
      }

      authData = await tokenService.getAuthDataFromToken(token, tenantId);
    }
    // Authenticate with API key
    else if (apiKey) {
      authData = await getAuthDataFromApiKey({ apiKey });
    }
    // Reject
    else {
      throw APIError.unauthenticated("Authentication failed");
    }

    const accessToken = tokenService.getAccessTokenFromAuthData(authData);

    return singleResponse({
      data: {
        accessToken,
        expiresIn: 3600, // 1 hour
        tenantId: authData.tenantId,
      },
    });
  }

  // static async refresh(body: RefreshTokenDto) {
  //   try {
  //     // TODO: Implement refresh token validation and new access token generation
  //     const accessToken = "placeholder-new-access-token";
  //     const expiresIn = 3600; // 1 hour

  //     return singleResponse({
  //       data: {
  //         accessToken,
  //         expiresIn,
  //       },
  //     });
  //   } catch (error) {
  //     throw APIError.unauthenticated("Invalid refresh token");
  //   }
  // }

  static async validate() {
    try {
      // TODO: Implement token validation logic
      // This should validate the token from the Authorization header
      return noContentResponse();
    } catch (error) {
      throw APIError.unauthenticated("Invalid token");
    }
  }

  static async introspect({ authorization }: IntrospectRequestDto) {
    const token = authorization.replace(/^Bearer\s/, "");
    const tokenAuthData = await tokenService.getAuthDataFromAccessToken(token);

    const data = {
      subjectType: tokenAuthData.userType,
      subjectId: tokenAuthData.userID,
      tenantId: tokenAuthData.tenantId,
      projectIds: tokenAuthData.projectIds,
      permissions: tokenAuthData.permissions,
      expires: tokenAuthData.expires,
      audience: tokenAuthData.audience,
    };

    return singleResponse({ data });
  }
}
