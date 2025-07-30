import log from "encore.dev/log";
import { randomBytes } from "crypto";
import { compare, hash } from "@node-rs/bcrypt";
import { APIError } from "encore.dev/api";
import { permissions as Permissions } from "~encore/clients";
import {
  getOffset,
  omitMetadata,
} from "@roots-ai/platform-libraries/utils/utils";
import type { ApiKey } from "@roots-ai/platform-types/api-key";
import type { AuthData } from "@roots-ai/platform-types/auth";
import { SubjectType } from "@roots-ai/platform-types/subject";
import { getAuthDataOrThrow } from "@/auth/backend/utils/check-access";
import { prisma } from "@/db/connection";
import {
  ApiKeySelect,
  ApiKeyWhereInput,
  ApiKeyOrderByWithRelationInput,
  ApiKeyWhereUniqueInput,
  ApiKeyCreateInput,
} from "@/db/client/models";
import {
  API_KEY_LENGTH_BYTES,
  API_KEY_PREFIX_LENGTH,
} from "@/identity/backend/constants/api-key.constants";
import { permissionsSelect } from "@/permissions/backend/constants/permission.constants";
import {
  combinePermissions,
  flattenPermissions,
} from "@/permissions/backend/utils/permission.utils";
import { rolesSelect } from "@/permissions/backend/constants/role.constants";
import { flattenRolePermissions } from "@/permissions/backend/utils/role.utils";
import type { ApiKeyService } from "@/identity/backend/types/api-key.interfaces";
import { ApiKeyDto } from "@/identity/backend/dto/api-key.dto";
import { CreateApiKeyDto } from "@/identity/backend/dto/create-api-key.dto";
import { ListApiKeysDto } from "@/identity/backend/dto/list-api-keys.dto";
import { ApiKeyResponseDto } from "@/identity/backend/dto/api-key-response.dto";
import { ApiKeyWithHashAndPermissionsResponseDto } from "@/identity/backend/dto/api-key-with-hash-and-permissions-response.dto";

const apiKeySelect: ApiKeySelect = {
  id: true,
  tenantId: true,
  projectIds: true,
  apiKeyPrefix: true,
  apiKeyHash: false, // Don't return the hashed key
  expiresAt: true,
};

// to be replaced with prisma-extension-soft-delete
const notDeleted = {
  deletedAt: null,
};

export const apiKeyService: ApiKeyService<ApiKeyResponseDto> = {
  findMany: async (tenantId, { page = 1 }: ListApiKeysDto) => {
    const where: ApiKeyWhereInput = {
      tenantId,
      ...notDeleted,
    };

    const [data, total] = await Promise.all([
      prisma.apiKey.findMany({
        select: apiKeySelect,
        where,
        ...getOffset(page),
        orderBy: {
          createdAt: "desc",
        } as ApiKeyOrderByWithRelationInput,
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

  findById: async (tenantId, id) => {
    const [apiKey, { data: roles }, { data: permissions }] = await Promise.all([
      _getApiKey({ id, tenantId }),
      Permissions.listRoles({ apiKeyId: id }),
      Permissions.listPermissions({ apiKeyId: id }),
    ]);

    return {
      ...apiKey,
      permissions: permissions.map(omitMetadata),
      roles: roles.map(omitMetadata),
    };
  },

  create: async (tenantId, data: CreateApiKeyDto) => {
    const authData = getAuthDataOrThrow();
    const { apiKey, apiKeyHash, apiKeyPrefix } = await generateApiKeyData();
    const { expiresAt } = data;

    const apiKeyData = await prisma.apiKey.create({
      data: {
        tenantId,
        apiKeyHash,
        apiKeyPrefix,
        createdBy: authData.userID,
        expiresAt,
      } as ApiKeyCreateInput,
      select: apiKeySelect,
    });

    return {
      apiKey, // Return the raw key only once
      ...apiKeyData,
      isExpired: isExpired(apiKeyData.expiresAt),
    };
  },

  update: async (): Promise<ApiKeyResponseDto> => {
    throw APIError.unimplemented(
      "Update operation is not supported for API keys",
    );
  },

  delete: async (tenantId, id): Promise<ApiKeyResponseDto> => {
    const authData = getAuthDataOrThrow();

    return await prisma.apiKey.update({
      data: { deletedAt: new Date(), deletedBy: authData.userID },
      where: {
        apiKeyId: { id, tenantId },
        ...notDeleted,
      } as ApiKeyWhereUniqueInput,
      select: apiKeySelect,
    });
  },
};

/**
 * A lot of manual steps instead of passing the whole ApiKey object
 * to avoid leaking sensitive data like apiKeyHash when not needed.
 */
async function _getApiKey(
  apiKey: Pick<ApiKey, "id" | "tenantId">,
): Promise<ApiKeyResponseDto>;
async function _getApiKey(
  apiKey: Pick<ApiKey, "apiKeyPrefix">,
): Promise<ApiKeyWithHashAndPermissionsResponseDto>;
async function _getApiKey(
  apiKey: Pick<ApiKey, "id" | "tenantId"> | Pick<ApiKey, "apiKeyPrefix">,
): Promise<ApiKeyResponseDto | ApiKeyWithHashAndPermissionsResponseDto> {
  const includeHash = "apiKeyPrefix" in apiKey;
  const select: ApiKeySelect = {
    ...apiKeySelect,
    ...(includeHash
      ? {
          apiKeyHash: includeHash, // Include the hashed key only if requested
          roles: rolesSelect,
          permissions: permissionsSelect,
        }
      : {}),
  };

  const where: ApiKeyWhereInput = {
    ...apiKey,
    ...notDeleted,
  };

  const data = await prisma.apiKey.findFirstOrThrow({
    select,
    where,
  });

  // Destructure the data to control what is returned
  // and avoid leaking sensitive information like apiKeyHash
  const { id, apiKeyPrefix, tenantId, projectIds, expiresAt } = data;

  return {
    id,
    apiKeyPrefix,
    tenantId,
    projectIds,
    expiresAt,
    isExpired: isExpired(expiresAt),
    ...(includeHash
      ? {
          apiKeyHash: data.apiKeyHash,
          permissions: flattenPermissions(data.permissions),
          roles: flattenRolePermissions(data.roles),
        }
      : {}),
  };
}

export async function getAuthDataFromApiKey({
  apiKey,
}: ApiKeyDto): Promise<AuthData> {
  try {
    const apiKeyPrefix = apiKey.substring(0, API_KEY_PREFIX_LENGTH);

    const apiKeyData = await _getApiKey({
      apiKeyPrefix,
    });

    const {
      id: userID,
      apiKeyHash,
      tenantId,
      projectIds,
      expiresAt,
    } = apiKeyData;

    const permissions = combinePermissions(
      apiKeyData.permissions,
      apiKeyData.roles,
    );

    await verifyApiKey(apiKey, apiKeyHash, expiresAt, permissions);

    return {
      userID,
      userType: SubjectType.ApiKey,
      tenantId,
      projectIds,
      permissions,
    };
  } catch (error) {
    const e = error as Error;
    log.error("Failed to authenticate with API Key:", {
      error: e.message,
    });
    throw APIError.unauthenticated("Invalid API Key");
  }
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
