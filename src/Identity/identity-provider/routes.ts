import { api } from "encore.dev/api";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@/_shared/responses";
import { IdentityProviderController } from "@/Identity/identity-provider/controller";
import type { IdentityProviderResponseDto } from "@/Identity/identity-provider/dto/identity-provider-response.dto";
import type { ListIdentityProvidersDto } from "@/Identity/identity-provider/dto/list-identity-providers.dto";
import type { CreateIdentityProviderDto } from "@/Identity/identity-provider/dto/create-identity-provider.dto";
import type { UpdateIdentityProviderDto } from "@/Identity/identity-provider/dto/update-identity-provider.dto";
import type { IdentityProviderByIdDto } from "@/Identity/identity-provider/dto/identity-provider-by-id.dto";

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
