/**
 * Authentication Middleware for Intelligence Service
 * Handles authentication and authorization
 */

import { APIError, ErrCode } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import log from "encore.dev/log";

export interface AuthContext {
  userId: string;
  organizationId: string;
  roles: string[];
  permissions: string[];
}

export function requireAuth(): AuthContext {
  try {
    const authData = getAuthData();

    if (!authData) {
      throw APIError.unauthenticated("Authentication required");
    }

    // Extract user information from auth data
    const userId = authData.userID; // TODO || authData.user_id;
    const organizationId = authData.organizationId; // TODO || authData.organization_id;

    if (!userId) {
      throw APIError.unauthenticated("Invalid authentication data: missing user ID");
    }

    if (!organizationId) {
      throw APIError.unauthenticated("Invalid authentication data: missing organization ID");
    }

    const context: AuthContext = {
      userId,
      organizationId,
      roles: authData.roles || [], // TODO
      permissions: authData.permissions || [],
    };

    log.debug("Authentication successful", {
      userId: context.userId,
      organizationId: context.organizationId,
      roleCount: context.roles.length,
      permissionCount: context.permissions.length,
    });

    return context;
  } catch (error) {
    if (error instanceof APIError) {
      throw error;
    }

    log.error("Authentication error", { error });
    throw APIError.unauthenticated("Authentication failed");
  }
}

export function requirePermission(permission: string): AuthContext {
  const context = requireAuth();

  if (!context.permissions.includes(permission) && !context.roles.includes("admin")) {
    log.warn("Permission denied", {
      userId: context.userId,
      organizationId: context.organizationId,
      requiredPermission: permission,
      userPermissions: context.permissions,
    });

    throw APIError.permissionDenied(`Permission required: ${permission}`);
  }

  log.debug("Permission check passed", {
    userId: context.userId,
    permission,
  });

  return context;
}

export function requireRole(role: string): AuthContext {
  const context = requireAuth();

  if (!context.roles.includes(role) && !context.roles.includes("admin")) {
    log.warn("Role required", {
      userId: context.userId,
      organizationId: context.organizationId,
      requiredRole: role,
      userRoles: context.roles,
    });

    throw APIError.permissionDenied(`Role required: ${role}`);
  }

  log.debug("Role check passed", {
    userId: context.userId,
    role,
  });

  return context;
}

export function optionalAuth(): AuthContext | null {
  try {
    return requireAuth();
  } catch (error) {
    log.debug("Optional authentication failed", { error });
    return null;
  }
}

export function validateOrganizationAccess(context: AuthContext, requestedOrganizationId: string): void {
  if (context.organizationId !== requestedOrganizationId && !context.roles.includes("admin")) {
    log.warn("Organization access denied", {
      userId: context.userId,
      userOrganizationId: context.organizationId,
      requestedOrganizationId,
    });

    throw APIError.permissionDenied("Access denied to requested organization");
  }
}

export function validateSessionOwnership(
  context: AuthContext,
  sessionUserId: string,
  sessionOrganizationId: string
): void {
  // Users can only access their own sessions within their organization
  if (context.userId !== sessionUserId || context.organizationId !== sessionOrganizationId) {
    if (!context.roles.includes("admin")) {
      log.warn("Session access denied", {
        userId: context.userId,
        organizationId: context.organizationId,
        sessionUserId,
        sessionOrganizationId,
      });

      throw APIError.permissionDenied("Access denied to requested session");
    }
  }
}
