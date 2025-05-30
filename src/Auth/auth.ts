import log from "encore.dev/log";
import { APIError, Gateway } from "encore.dev/api";
import { authHandler } from "encore.dev/auth";
import { AuthData, AuthParams, Token } from "@/Auth/models";
import { getAuthDataFromApiKey } from "@/Auth/api-key/service";
import { getAuthDataFromToken } from "@/Auth/token/service";

export const validateAuth = authHandler<AuthParams, AuthData>(
  async ({ authorization, apiKey }): Promise<AuthData> => {
    log.info("Authentication handler invoked", {
      authorization: !!authorization,
      apiKey: !!apiKey,
    });

    if (authorization) {
      log.info("Authorization header provided");
      const token = authorization.replace(/^Bearer\s/, "");

      if (!token) {
        throw APIError.unauthenticated("No token provided");
      }

      try {
        return await getAuthDataFromToken({ token });
      } catch (error) {
        const e = error as Error;
        log.error("Failed to authenticate with token:", { error: e.message });
        throw APIError.unauthenticated("Invalid token");
      }
    }

    if (apiKey) {
      log.info("API Key provided");

      try {
        return await getAuthDataFromApiKey({ apiKey });
      } catch (error) {
        const e = error as Error;
        log.error("Failed to authenticate with API Key:", {
          error: e.message,
        });
        throw APIError.unauthenticated("Invalid API Key");
      }
    }

    log.warn("No authentication method provided");
    throw APIError.unauthenticated("No authentication method provided");
  },
);

export const gateway = new Gateway({
  authHandler: validateAuth,
});
