/**
 * Authentication Middleware for Intelligence Service
 * Handles authentication and authorization
 */

import { APIError, ErrCode } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import log from "encore.dev/log";

export interface AuthContext {
  userId: string;
  tenantId: string;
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
    const userId = authData.userID || authData.user_id;
    const tenantId = authData.tenantID || authData.tenant_id;
    
    if (!userId) {
      throw APIError.unauthenticated("Invalid authentication data: missing user ID");
    }

    if (!tenantId) {
      throw APIError.unauthenticated("Invalid authentication data: missing tenant ID");
    }

    const context: AuthContext = {
      userId,
      tenantId,
      roles: authData.roles || [],
      permissions: authData.permissions || [],
    };

    log.debug("Authentication successful", {
      userId: context.userId,
      tenantId: context.tenantId,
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
      tenantId: context.tenantId,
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
      tenantId: context.tenantId,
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

export function validateTenantAccess(context: AuthContext, requestedTenantId: string): void {
  if (context.tenantId !== requestedTenantId && !context.roles.includes("admin")) {
    log.warn("Tenant access denied", {
      userId: context.userId,
      userTenantId: context.tenantId,
      requestedTenantId,
    });
    
    throw APIError.permissionDenied("Access denied to requested tenant");
  }
}

export function validateSessionOwnership(
  context: AuthContext,
  sessionUserId: string,
  sessionTenantId: string
): void {
  // Users can only access their own sessions within their tenant
  if (context.userId !== sessionUserId || context.tenantId !== sessionTenantId) {
    if (!context.roles.includes("admin")) {
      log.warn("Session access denied", {
        userId: context.userId,
        tenantId: context.tenantId,
        sessionUserId,
        sessionTenantId,
      });
      
      throw APIError.permissionDenied("Access denied to requested session");
    }
  }
}