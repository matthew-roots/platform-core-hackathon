import { api } from "encore.dev/api";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@/_shared/responses";
import { IdentityProviderController } from "@/Auth/identity-provider/controller";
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
  IdentityProviderController.listIdentityProviders,
);

export const createIdentityProvider = api<
  CreateIdentityProviderDto,
  SingleResponse<IdentityProviderResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/identity-provider",
  },
  IdentityProviderController.createIdentityProvider,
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
  IdentityProviderController.updateIdentityProvider,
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
  IdentityProviderController.deleteIdentityProvider,
);
