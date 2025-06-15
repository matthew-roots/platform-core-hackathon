import log from "encore.dev/log";
import { APIError, Gateway } from "encore.dev/api";
import { authHandler } from "encore.dev/auth";
import { AuthData, AuthParams } from "@/Auth/models";
import { getAuthDataFromApiKey } from "@/Auth/api-key/service";
import { getAuthDataFromAccessToken } from "@/Auth/token/service";
import { extractTokenFromHeader } from "@/Auth/token/utils";

export const validateAuth = authHandler<AuthParams, AuthData>(
  async ({ authorization, apiKey }) => {
    log.info("Authentication handler invoked", {
      authorization: !!authorization,
      apiKey: !!apiKey,
    });

    if (authorization) {
      const token = extractTokenFromHeader(authorization);

      return await getAuthDataFromAccessToken(token);
    }

    if (apiKey) {
      return await getAuthDataFromApiKey({ apiKey });
    }

    log.warn("No authentication method provided");
    throw APIError.unauthenticated("No authentication method provided");
  },
);

export const gateway = new Gateway({
  authHandler: validateAuth,
});
