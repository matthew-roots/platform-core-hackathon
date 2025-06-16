import log from "encore.dev/log";
import { APIError, Gateway } from "encore.dev/api";
import { authHandler } from "encore.dev/auth";
import { AuthData, AuthParams } from "@/Identity/models";
import { getAuthDataFromApiKey } from "@/Identity/api-key/service";
import { getAuthDataFromAccessToken } from "@/Identity/token/service";
import { extractTokenFromHeader } from "@/Identity/token/utils";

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
