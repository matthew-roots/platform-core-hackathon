import { APIError } from "encore.dev/api";
import { apiKeyEntity } from "@roots-ai/platform-libraries/permissions/entities";
import { hasPermissionTo } from "@roots-ai/platform-libraries/permissions/has-permission-to";
import { ApiPermission } from "@roots-ai/platform-libraries/permissions/decorator";
import {
  singleResponse,
  paginatedResponse,
  noContentResponse,
} from "@roots-ai/platform-libraries/utils/utils";
import {
  getAuthDataOrThrow,
  checkOrganizationAccess,
} from "@/auth/utils/check-access";
import { apiKeyService } from "@/api-key/api-key.service";
import type { ListApiKeysDto } from "./dto/list-api-keys.dto";
import type { CreateApiKeyDto } from "./dto/create-api-key.dto";
import type { ApiKeyByIdDto } from "./dto/api-key-by-id.dto";
import { ApiKeyResponseDto } from "./dto/api-key-response.dto";

export class ApiKeyController {
  @ApiPermission(apiKeyEntity, "list")
  static async listApiKeys({ page = 1 }: ListApiKeysDto) {
    const authData = getAuthDataOrThrow();

    const { data, total } = await apiKeyService.findMany(
      authData.organizationId,
      {
        page,
      },
    );

    const response = { data, total, page };
    return paginatedResponse<ApiKeyResponseDto>(response);
  }

  @ApiPermission(apiKeyEntity, "create")
  static async createApiKey(data: CreateApiKeyDto) {
    checkOrganizationAccess(data.organizationId);

    const apiKey = await apiKeyService.create(data.organizationId, data);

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

    const data = await apiKeyService.findById(authData.organizationId, id);

    return singleResponse<ApiKeyResponseDto>({ data });
  }

  @ApiPermission(apiKeyEntity, "delete")
  static async deactivateApiKey({ id }: ApiKeyByIdDto) {
    const authData = getAuthDataOrThrow();

    const data = await apiKeyService.delete(authData.organizationId, id);
    if (!data) {
      throw APIError.notFound("API key not found");
    }

    return noContentResponse();
  }
}
