import { APIError } from "encore.dev/api";
import {
  singleResponse,
  noContentResponse,
  getAuthDataOrThrow,
} from "@/_shared/utils";
import {
  getAuthDataFromAccessToken,
  getAuthDataFromIdentityToken,
  getTokenFromAuthData,
} from "@/Auth/token/service";
import { getAuthDataFromApiKey } from "@/Auth/api-key/service";
import { SubjectType, type AuthData } from "@/Auth/models";
import type { RefreshTokenDto } from "@/Auth/token/dto/refresh-token.dto";
import type { AuthenticateRequestDto } from "@/Auth/token/dto/authenticate-request.dto";
import { IntrospectRequestDto } from "@/Auth/token/dto/introspect-request.dto";
import type { IntrospectResponseDto } from "@/Auth/token/dto/introspect-response.dto";
import { extractTokenFromHeader } from "@/Auth/token/utils";

export class TokenController {
  static async authenticate(req: AuthenticateRequestDto) {
    let authData: AuthData;

    // Authenticate with identity token provided by SSO or Managed Identity
    if (req.token) {
      const token = extractTokenFromHeader(req.token);
      const tenantId = req.tenantId;

      if (!tenantId) {
        throw APIError.failedPrecondition("Missing tenantId");
      }

      authData = await getAuthDataFromIdentityToken(token, tenantId);
    }
    // Authenticate with API key
    else if (req.apiKey) {
      authData = await getAuthDataFromApiKey({ apiKey: req.apiKey });
    }
    // Reject
    else {
      throw APIError.unauthenticated("Authentication failed");
    }

    const accessToken = getTokenFromAuthData(authData);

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
    const tokenAuthData = await getAuthDataFromAccessToken(token);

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
