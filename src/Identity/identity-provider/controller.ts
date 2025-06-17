import { APIError } from "encore.dev/api";
import { identityProviderEntity } from "@/_shared/entities";
import { ApiPermission } from "@/_shared/permissions/decorator";
import {
  singleResponse,
  paginatedResponse,
  noContentResponse,
} from "@/_shared/utils";
import { identityProviderService } from "@/Identity/identity-provider/service";
import type { IdentityProviderResponseDto } from "@/Identity/identity-provider/dto/identity-provider-response.dto";
import type { ListIdentityProvidersDto } from "@/Identity/identity-provider/dto/list-identity-providers.dto";
import type { CreateIdentityProviderDto } from "@/Identity/identity-provider/dto/create-identity-provider.dto";
import type { UpdateIdentityProviderDto } from "@/Identity/identity-provider/dto/update-identity-provider.dto";
import type { IdentityProviderByIdDto } from "@/Identity/identity-provider/dto/identity-provider-by-id.dto";

export class IdentityProviderController {
  @ApiPermission(identityProviderEntity, "list")
  static async listIdentityProviders({ page = 1 }: ListIdentityProvidersDto) {
    const { data, total } = await identityProviderService.findMany({
      page,
    });

    const response = { data, total, page };
    return paginatedResponse<IdentityProviderResponseDto>(response);
  }

  @ApiPermission(identityProviderEntity, "create")
  static async createIdentityProvider(
    identityProvider: CreateIdentityProviderDto,
  ) {
    const data = await identityProviderService.create(identityProvider);

    return singleResponse<IdentityProviderResponseDto>({ data });
  }

  @ApiPermission(identityProviderEntity, "update")
  static async updateIdentityProvider(
    identityProvider: UpdateIdentityProviderDto,
  ) {
    const data = await identityProviderService.update(
      identityProvider.id,
      identityProvider,
    );

    if (!data) {
      throw APIError.notFound("Identity provider not found");
    }

    return singleResponse<IdentityProviderResponseDto>({ data });
  }

  @ApiPermission(identityProviderEntity, "delete")
  static async deleteIdentityProvider({ id }: IdentityProviderByIdDto) {
    const data = await identityProviderService.delete(id);

    if (!data) {
      throw APIError.notFound("Identity provider not found");
    }

    return noContentResponse();
  }
}
