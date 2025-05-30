import { api, APIError } from "encore.dev/api";
import { identityProviderEntity } from "@/_shared/entities";
import { hasPermissionTo } from "@/_shared/has-permission-to";
import {
  getAuthDataOrThrow,
  singleResponse,
  paginatedResponse,
} from "@/_shared/utils";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@/_shared/responses";
import { IdentityProviderService } from "@/Auth/identity-provider/service";
import type { IdentityProviderResponseDto } from "@/Auth/identity-provider/dto/identity-provider-response.dto";
import type { ListIdentityProvidersDto } from "@/Auth/identity-provider/dto/list-identity-providers.dto";
import type { CreateIdentityProviderDto } from "@/Auth/identity-provider/dto/create-identity-provider.dto";
import type { UpdateIdentityProviderDto } from "@/Auth/identity-provider/dto/update-identity-provider.dto";
import type { IdentityProviderByIdDto } from "@/Auth/identity-provider/dto/identity-provider-by-id.dto";

export const listIdentityProviders = api<
  ListIdentityProvidersDto,
  PaginatedListResponse<IdentityProviderResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/identity-provider",
    tags: ["paginated"],
  },
  async ({ page = 1 }) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "list", identityProviderEntity);

    const { data, total } = await IdentityProviderService.findMany({
      page,
    });

    const response = { data, total, page };
    return paginatedResponse<IdentityProviderResponseDto>(response);
  },
);

export const createIdentityProvider = api<
  CreateIdentityProviderDto,
  SingleResponse<IdentityProviderResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "PUT",
    path: "/identity-provider",
  },
  async (identityProvider) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "create", identityProviderEntity);

    const data = await IdentityProviderService.create(identityProvider);

    return singleResponse<IdentityProviderResponseDto>({ data });
  },
);

export const updateIdentityProvider = api<
  UpdateIdentityProviderDto,
  SingleResponse<IdentityProviderResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "PATCH",
    path: "/identity-provider/:id",
  },
  async (identityProvider) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "update", identityProviderEntity);

    const data = await IdentityProviderService.update(
      identityProvider.id,
      identityProvider,
    );

    if (!data) {
      throw APIError.notFound("Identity provider not found");
    }

    return singleResponse<IdentityProviderResponseDto>({ data });
  },
);

export const deleteIdentityProvider = api<
  IdentityProviderByIdDto,
  NoContentResponse
>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/identity-provider/:id",
  },
  async ({ id }) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "delete", identityProviderEntity);

    const data = await IdentityProviderService.delete(id);

    if (!data) {
      throw APIError.notFound("Identity provider not found");
    }

    return {};
  },
);
