import log from "encore.dev/log";
import { APIError, ErrCode, Gateway } from "encore.dev/api";
import { authHandler } from "encore.dev/auth";
import type { AuthData } from "@roots-ai/platform-types/auth";
import { AuthParams } from "@/identity/backend/models/models";
import { getAuthDataFromApiKey } from "@/identity/backend/services/api-key.service";
import { tokenService } from "@/identity/backend/services/token.service";
import { extractTokenFromHeader } from "@/identity/backend/utils/token.utils";

export const validateAuth = authHandler<AuthParams, AuthData>(
  async ({ authorization, apiKey }) => {
    log.info("Authentication handler invoked", {
      authorization: !!authorization,
      apiKey: !!apiKey,
    });

    try {
      if (authorization) {
        const token = extractTokenFromHeader(authorization);

        return await tokenService.getAuthDataFromAccessToken(token);
      }

      if (apiKey) {
        return await getAuthDataFromApiKey({ apiKey });
      }

      log.warn("No authentication method provided");
      throw APIError.unauthenticated("No authentication method provided");
    } catch (error) {
      if (error instanceof APIError && error.code === ErrCode.Unauthenticated) {
        throw error;
      }

      const e = error as Error;
      log.error("Authentication failed", {
        message: e.message,
        name: e.name,
        cause: e.cause,
      });
      throw APIError.internal("Authentication failed", e);
    }
  },
);

export const gateway = new Gateway({
  authHandler: validateAuth,
});
