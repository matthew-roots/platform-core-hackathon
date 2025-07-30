import { APIError } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import { tenantId } from "@roots-ai/platform-types/base-models";

export function checkTenantAccess(tenantId: tenantId) {
  const authData = getAuthDataOrThrow();

  if (tenantId !== authData.tenantId) {
    throw APIError.permissionDenied(
      "You are not allowed to access this tenant",
    );
  }
}

export function checkProjectAccess(projectId: string) {
  const authData = getAuthDataOrThrow();

  if (!authData.projectIds.includes(projectId)) {
    throw APIError.permissionDenied(
      "You are not allowed to access this project",
    );
  }
}

export const getAuthDataOrThrow = () => {
  const authData = getAuthData();
  if (!authData) {
    throw APIError.unauthenticated("Authentication required");
  }
  return authData;
};
