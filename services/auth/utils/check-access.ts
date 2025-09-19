import { APIError } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import { organizationId } from "@roots-ai/platform-types/base-models";

export function checkOrganizationAccess(organizationId: organizationId) {
  const authData = getAuthDataOrThrow();

  if (organizationId !== authData.organizationId) {
    throw APIError.permissionDenied(
      "You are not allowed to access this organization",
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
