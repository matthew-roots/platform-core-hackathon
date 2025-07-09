import log from "encore.dev/log";
import { APIError, ErrCode, Gateway } from "encore.dev/api";
import { authHandler } from "encore.dev/auth";
import { AuthData, AuthParams } from "@/Identity/models";
import { getAuthDataFromApiKey } from "@/Identity/api-key/service";
import { tokenService } from "@/Identity/token/service";
import { extractTokenFromHeader } from "@/Identity/token/utils";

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
