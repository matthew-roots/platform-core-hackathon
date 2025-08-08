import { api } from "encore.dev/api";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@roots-ai/platform-types/responses";
import { ApiKeyController } from "@/api-key/api-key.controller";
import type { ListApiKeysDto } from "./dto/list-api-keys.dto";
import type { CreateApiKeyDto } from "./dto/create-api-key.dto";
import type { ApiKeyByIdDto } from "./dto/api-key-by-id.dto";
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
  ApiKeyController.listApiKeys,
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
  ApiKeyController.createApiKey,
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
  ApiKeyController.getApiKeyById,
);

export const deactivateApiKey = api<ApiKeyByIdDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/api-key/:id",
  },
  ApiKeyController.deactivateApiKey,
);
