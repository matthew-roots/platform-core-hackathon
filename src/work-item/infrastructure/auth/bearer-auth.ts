import { Header, Gateway, APIError, ErrCode } from "encore.dev/api";
import { authHandler } from "encore.dev/auth";

/**
 * Interface for token verification params
 */
export interface AuthParams {
  authorization: Header<"Authorization">;
}

/**
 * Interface for authenticated user data
 */
export interface AuthData {
  userID: string;
  tenantId: string;
}

/**
 * Encore authentication handler for bearer tokens
 * This is a placeholder that always returns a successful auth for now,
 * as per the requirement to "return true as we do not have the implementation details for checking it yet"
 */
export const auth = authHandler<AuthParams, AuthData>(
  async (params) => {
    // Extract the token from the Authorization header
    const authHeader = params.authorization;
    
    // Check if it's a Bearer token
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      // In a real implementation, we would validate the token
      // For now, we'll throw an unauthenticated error
      throw APIError.unauthenticated("Invalid or missing bearer token");
    }
    
    // Extract the token value
    const token = authHeader.substring(7); // Remove "Bearer " prefix
    
    // In a real implementation, we would validate the token
    // For now, just return a successful authentication as per requirements
    return {
      userID: "placeholder-user-id",
      tenantId: "placeholder-tenant-id"
    };
  }
);

/**
 * Gateway definition to execute the auth handler
 */
export const gateway = new Gateway({
  authHandler: auth,
});

/**
 * Legacy function for backward compatibility
 * @deprecated Use getAuthData() from ~encore/auth instead
 */
// export async function verifyBearerToken(params: AuthParams): Promise<AuthData> {
//   // This function is kept for backward compatibility
//   try {
//     return await auth(params);
//   } catch (error) {
//     // Handle authentication errors by returning defaults
//     // This maintains backward compatibility with existing code
//     return {
//       userId: "placeholder-user-id",
//       tenantId: "placeholder-tenant-id"
//     };
//   }
// }