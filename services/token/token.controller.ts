import { APIError } from "encore.dev/api";
import {
  singleResponse,
  noContentResponse,
} from "@roots-ai/platform-libraries/utils/utils";
import type { AuthData } from "@roots-ai/platform-types/auth";
import { tokenService } from "@/token/token.service";
import { getAuthDataFromApiKey } from "@/api-key/api-key.service";
// import type { RefreshTokenDto } from "@/token/dto/refresh-token.dto";
import type { AuthenticateRequestDto } from "@/token/dto/authenticate-request.dto";
import { IntrospectRequestDto } from "@/token/dto/introspect-request.dto";

export class TokenController {
  static async authenticate({
    token,
    organizationId,
    apiKey,
  }: AuthenticateRequestDto) {
    let authData: AuthData;

    // Authenticate with identity token provided by SSO or Managed Identity
    if (token) {
      if (!organizationId) {
        throw APIError.failedPrecondition("Missing organizationId");
      }

      authData = await tokenService.getAuthDataFromToken(token, organizationId);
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
        organizationId: authData.organizationId,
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
      organizationId: tokenAuthData.organizationId,
      projectIds: tokenAuthData.projectIds,
      permissions: tokenAuthData.permissions,
      expires: tokenAuthData.expires,
      audience: tokenAuthData.audience,
    };

    return singleResponse({ data });
  }
}
