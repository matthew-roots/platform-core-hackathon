import { APIError } from "encore.dev/api";
import { apiKeyEntity } from "@/libraries/permissions/entities";
import { hasPermissionTo } from "@/libraries/permissions/has-permission-to";
import { ApiPermission } from "@/libraries/permissions/decorator";
import {
  getAuthDataOrThrow,
  singleResponse,
  paginatedResponse,
  checkTenantAccess,
  noContentResponse,
} from "@/libraries/utils/utils";
import { apiKeyService } from "@/services/identity/backend/services/api-key.service";
import type { ListApiKeysDto } from "@/services/identity/backend/dto/list-api-keys.dto";
import type { CreateApiKeyDto } from "@/services/identity/backend/dto/create-api-key.dto";
import type { ApiKeyByIdDto } from "@/services/identity/backend/dto/api-key-by-id.dto";
import { ApiKeyResponseDto } from "@/services/identity/backend/dto/api-key-response.dto";

export class ApiKeyController {
  @ApiPermission(apiKeyEntity, "list")
  static async listApiKeys({ page = 1 }: ListApiKeysDto) {
    const authData = getAuthDataOrThrow();

    const { data, total } = await apiKeyService.findMany(authData.tenantId, {
      page,
    });

    const response = { data, total, page };
    return paginatedResponse<ApiKeyResponseDto>(response);
  }

  @ApiPermission(apiKeyEntity, "create")
  static async createApiKey(data: CreateApiKeyDto) {
    checkTenantAccess(data.tenantId);

    const apiKey = await apiKeyService.create(data.tenantId, data);

    return singleResponse<ApiKeyResponseDto>({ data: apiKey });
  }

  @ApiPermission(apiKeyEntity, "read")
  static async getApiKeyById({ id }: ApiKeyByIdDto) {
    const authData = getAuthDataOrThrow();

    // Always allow API key owner to read their own key
    // but if you are not the owner, must have list permissions
    if (id !== authData.userID) {
      hasPermissionTo(authData, "list", apiKeyEntity);
    }

    const data = await apiKeyService.findById(authData.tenantId, id);

    return singleResponse<ApiKeyResponseDto>({ data });
  }

  @ApiPermission(apiKeyEntity, "delete")
  static async deactivateApiKey({ id }: ApiKeyByIdDto) {
    const authData = getAuthDataOrThrow();

    const data = await apiKeyService.delete(authData.tenantId, id);
    if (!data) {
      throw APIError.notFound("API key not found");
    }

    return noContentResponse();
  }
}
