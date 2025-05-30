import { api, APIError } from "encore.dev/api";
import { apiKeyEntity } from "@/_shared/entities";
import { hasPermissionTo } from "@/_shared/has-permission-to";
import {
  getAuthDataOrThrow,
  singleResponse,
  paginatedResponse,
} from "@/_shared/utils";
import type {
  SingleResponse,
  PaginatedListResponse,
} from "@/_shared/responses";
import type { ApiKey } from "@/Auth/models";
import { ApiKeyService } from "@/Auth/api-key/service";
import type { ApiKeyDto } from "@/Auth/api-key/dto/api-key.dto";
import type { ListApiKeysDto } from "@/Auth/api-key/dto/list-api-keys.dto";
import type { CreateApiKeyDto } from "@/Auth/api-key/dto/create-api-key.dto";
import type { ApiKeyByIdDto } from "@/Auth/api-key/dto/api-key-by-id.dto";
import { ApiKeyResponseDto } from "./dto/api-key-response.dto";

export const listApiKeys = api<
  ListApiKeysDto,
  PaginatedListResponse<ApiKeyResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/api-key",
    tags: ["paginated"],
  },
  async ({ page = 1 }) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "list", apiKeyEntity);

    const { data, total } = await ApiKeyService.findMany(authData.tenantId, {
      page,
    });

    const response = { data, total, page };
    return paginatedResponse<ApiKeyResponseDto>(response);
  },
);

export const createApiKey = api<
  CreateApiKeyDto,
  SingleResponse<ApiKeyResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/api-key",
  },
  async (apiKey) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "create", apiKeyEntity);

    if (apiKey.tenantId !== authData.tenantId) {
      throw APIError.permissionDenied(
        "You are not allowed to access this tenant",
      );
    }

    const data = await ApiKeyService.create(authData.tenantId, apiKey);

    return singleResponse<ApiKeyResponseDto>({ data });
  },
);

export const getApiKeyById = api<
  ApiKeyByIdDto,
  SingleResponse<ApiKeyResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/api-key/:id",
  },
  async ({ id, includePermissions }) => {
    const authData = getAuthDataOrThrow();

    // Always allow API key owner to read their own key
    if (id !== authData.userID) {
      hasPermissionTo(authData, "read", apiKeyEntity);
    }

    const data = await ApiKeyService.findById(
      authData.tenantId,
      id,
      includePermissions,
    );

    return singleResponse<ApiKeyResponseDto>({ data });
  },
);

export const deactivateApiKey = api<ApiKeyByIdDto, SingleResponse<ApiKey>>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/api-key/:id",
  },
  async ({ id }) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "deactivate", apiKeyEntity);

    const data = await ApiKeyService.deactivate(authData.tenantId, id);
    if (!data) {
      throw APIError.notFound("API key not found");
    }

    return singleResponse<ApiKey>({ data });
  },
);
