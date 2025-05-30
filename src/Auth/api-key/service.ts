import log from "encore.dev/log";
import { randomBytes } from "crypto";
import { compare, hash } from "bcrypt";
import { tenantId } from "@/_shared/base-models";
import { getAuthDataOrThrow, getOffset } from "@/_shared/utils";
import { prisma } from "@/Auth/database";
import { ApiKey, AuthData, SubjectType } from "@/Auth/models";
import {
  API_KEY_LENGTH_BYTES,
  API_KEY_PREFIX_LENGTH,
} from "@/Auth/api-key/constants";
import { permissionsSelect } from "@/Auth/permission/constants";
import { flattenPermissions, toPermissionKey } from "@/Auth/permission/utils";
import { rolesSelect } from "@/Auth/role/constants";
import { flattenRoles } from "@/Auth/role/utils";
import { ApiKeyDto } from "@/Auth/api-key/dto/api-key.dto";
import { CreateApiKeyDto } from "@/Auth/api-key/dto/create-api-key.dto";
import { ListApiKeysDto } from "./dto/list-api-keys.dto";
import { ApiKeySelect, ApiKeyWhereInput } from "@/Auth/db/client/models";

type _ApiKeyPermissionsResult = {
  roles: Record<string, any>[];
  permissions: Record<string, any>[];
};
type ApiKeyWithHashResult = Omit<
  ApiKey,
  "createdAt" | "createdBy" | "deletedAt" | "deletedBy"
>;
type ApiKeyResult = Omit<ApiKeyWithHashResult, "apiKeyHash">;
type ApiKeyWithPermissionsResult = ApiKeyResult & _ApiKeyPermissionsResult;
type ApiKeyWithHashAndPermissionsResult = ApiKeyWithHashResult &
  _ApiKeyPermissionsResult;

// columns to select from the API key table
const apiKeySelect = {
  id: true,
  tenantId: true,
  projectIds: true,
  apiKeyPrefix: true,
  apiKeyHash: false, // Don't return the hashed key
  expiresAt: true,
};

const notDeleted = {
  deletedAt: null,
};

export const ApiKeyService = {
  findMany: async (tenantId: tenantId, { page = 1 }: ListApiKeysDto) => {
    const where = {
      tenantId,
      ...notDeleted,
    };

    const [data, total] = await prisma.$transaction([
      prisma.apiKey.findMany({
        select: apiKeySelect,
        where,
        ...getOffset(page),
      }),
      prisma.apiKey.count({
        where,
      }),
    ]);

    return {
      data: data.map((apiKey) => ({
        ...apiKey,
        isExpired: isExpired(apiKey.expiresAt),
      })),
      total,
    };
  },

  findById: async (
    tenantId: tenantId,
    id: ApiKey["id"],
    includePermissions: boolean = false,
  ) => {
    const data = includePermissions
      ? await _getApiKey({ id, tenantId }, true)
      : await _getApiKey({ id, tenantId }, false);

    const { apiKeyPrefix, projectIds, expiresAt } = data;

    return {
      id,
      tenantId,
      projectIds,
      apiKeyPrefix,
      expiresAt,
      isExpired: isExpired(expiresAt),
      ...(includePermissions
        ? {
            permissions: (data as ApiKeyWithPermissionsResult).permissions,
            roles: (data as ApiKeyWithPermissionsResult).roles,
          }
        : {}),
    };
  },

  create: async (tenantId: tenantId, data: CreateApiKeyDto) => {
    const authData = getAuthDataOrThrow();
    const { apiKey, apiKeyHash, apiKeyPrefix } = await generateApiKeyData();
    const { expiresAt } = data;

    try {
      const apiKeyData = await prisma.apiKey.create({
        data: {
          tenantId,
          apiKeyHash,
          apiKeyPrefix,
          createdBy: authData.userID,
          expiresAt,
        },
        select: apiKeySelect,
      });

      return {
        ...apiKeyData,
        isExpired: isExpired(apiKeyData.expiresAt),
        apiKey, // Return the raw key only once
      };
    } catch (error) {
      const e = error as Error;
      log.error("Failed to create API key:", { error: e.message });
      throw new Error("Failed to create API key.");
    }
  },

  deactivate: async (tenantId: tenantId, id: ApiKey["id"]): Promise<ApiKey> => {
    const authData = getAuthDataOrThrow();

    return await prisma.apiKey.update({
      where: { apiKeyId: { id, tenantId } },
      data: { deletedAt: new Date(), deletedBy: authData.userID },
    });
  },
};

/**
 * A lot of manual steps instead of passing the whole ApiKey object
 * to avoid leaking sensitive data like apiKeyHash when not needed.
 */
async function _getApiKey(
  apiKey: Pick<ApiKey, "id" | "tenantId">,
  includePermissions: false,
): Promise<ApiKeyResult>;
async function _getApiKey(
  apiKey: Pick<ApiKey, "id" | "tenantId">,
  includePermissions: true,
): Promise<ApiKeyWithPermissionsResult>;
async function _getApiKey(
  apiKey: Pick<ApiKey, "apiKeyPrefix">,
  includePermissions: true,
  includeHash: true,
): Promise<ApiKeyWithHashAndPermissionsResult>;
async function _getApiKey(
  apiKey: Partial<ApiKey>,
  includePermissions = false,
  includeHash = false,
): Promise<
  | ApiKeyResult
  | ApiKeyWithPermissionsResult
  | ApiKeyWithHashAndPermissionsResult
> {
  const select: ApiKeySelect = {
    ...apiKeySelect,
    ...(includeHash ? { apiKeyHash: true } : {}),
    ...(includePermissions
      ? {
          roles: rolesSelect,
          permissions: permissionsSelect,
        }
      : {}),
  };

  const where: ApiKeyWhereInput = {
    ...notDeleted,
  };
  if ("apiKeyPrefix" in apiKey) {
    where.apiKeyPrefix = apiKey.apiKeyPrefix;
  }
  if ("id" in apiKey) {
    where.id = apiKey.id;
    where.tenantId = apiKey.tenantId;
  }

  const data = await prisma.apiKey.findFirstOrThrow({
    select,
    where,
  });

  const { id, apiKeyPrefix, tenantId, projectIds, expiresAt } = data;

  return {
    id,
    apiKeyPrefix,
    tenantId,
    projectIds,
    expiresAt,
    ...(includeHash ? { apiKeyHash: data.apiKeyHash } : {}),
    ...(includePermissions
      ? {
          permissions: flattenPermissions(data.permissions),
          roles: flattenRoles(data.roles),
        }
      : {}),
  };
}

export async function getAuthDataFromApiKey({
  apiKey,
}: ApiKeyDto): Promise<AuthData> {
  const apiKeyPrefix = apiKey.substring(0, API_KEY_PREFIX_LENGTH);

  // find by prefix
  const apiKeyData = await _getApiKey(
    {
      apiKeyPrefix,
    },
    true, // include permissions
    true, // include hash
  );

  if (!apiKeyData) {
    throw new Error("API key not found");
  }

  const {
    id: userID,
    apiKeyHash,
    tenantId,
    projectIds,
    expiresAt,
  } = apiKeyData;

  const permissionsSet = new Set<string>();
  apiKeyData.permissions.map((p) => permissionsSet.add(toPermissionKey(p)));
  apiKeyData.roles.map((r) =>
    r.permissions?.map((p) => permissionsSet.add(toPermissionKey(p))),
  );
  const permissions = Array.from(permissionsSet);

  await verifyApiKey(apiKey, apiKeyHash, expiresAt, permissions);

  log.warn("Permissions from API key:", {
    permissions,
  });

  return {
    userID,
    userType: SubjectType.ApiKey,
    tenantId,
    projectIds,
    permissions,
  };
}

/**
 * Compares a plaintext API key with its hashed version
 */
export async function verifyApiKey(
  apiKey: string,
  apiKeyHash: string,
  expiresAt: Date | null,
  permissions: string[],
): Promise<boolean> {
  if (isExpired(expiresAt)) {
    throw new Error("API key has expired");
  }

  const isValid = await compare(apiKey, apiKeyHash);
  if (!isValid) {
    throw new Error("API key verification failed");
  }

  if (permissions.length === 0) {
    throw new Error("API key has no permissions");
  }

  return true;
}

function isExpired(expiresAt: Date | null): boolean {
  if (!expiresAt) {
    return false; // No expiration date means it doesn't expire
  }
  return expiresAt < new Date();
}

/**
 * Hashes an API key for secure storage
 */
async function hashApiKey(apiKey: string) {
  // 12 bcrypt rounds (higher is slower but more secure)
  return await hash(apiKey, 12);
}

/**
 * Generates a secure API key, its prefix, and its hash.
 *
 * @returns An object containing the full API key, prefix, and hash.
 */
export async function generateApiKeyData(): Promise<{
  apiKey: string;
  apiKeyPrefix: string;
  apiKeyHash: string;
}> {
  // Generates a cryptographically secure random string for the key
  const bytes = randomBytes(API_KEY_LENGTH_BYTES);
  // Use base64url encoding which is safe for URLs and filenames
  const apiKey = bytes.toString("base64url").replace(/=/g, "");
  const apiKeyPrefix = apiKey.substring(0, API_KEY_PREFIX_LENGTH);

  /**
   * The probability of crypto.randomBytes(API_KEY_LENGTH_BYTES)
   * generating the same sequence of bytes twice is incredibly small
   * (1/2^256). Therefore, the fullApiKey will be unique for all
   * practical purposes.
   *
   * Since the fullApiKey is unique, and bcrypt is a cryptographic
   * hash function, the resulting keyHash will also be unique
   * (barring theoretical hash collisions, which are not a practical
   * concern with bcrypt for this purpose).
   */
  const apiKeyHash = await hashApiKey(apiKey);
  return { apiKey, apiKeyPrefix, apiKeyHash };
}
