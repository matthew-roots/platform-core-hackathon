import { APIError } from "encore.dev/api";
import { userIdentityEntity } from "@/_shared/entities";
import { ApiPermission } from "@/_shared/permissions/decorator";
import {
  singleResponse,
  paginatedResponse,
  getAuthDataOrThrow,
  noContentResponse,
} from "@/_shared/utils";
import { userIdentityService } from "@/Identity/user-identity/service";
import type { UserIdentityResponseDto } from "@/Identity/user-identity/dto/user-identity-response.dto";
import type { ListUserIdentitiesDto } from "@/Identity/user-identity/dto/list-user-identities.dto";
import type { CreateUserIdentityDto } from "@/Identity/user-identity/dto/create-user-identity.dto";
import type { UserIdentityByUserIdDto } from "@/Identity/user-identity/dto/user-identity-by-user-id.dto";
import type { UserIdentityByProviderUserIdDto } from "@/Identity/user-identity/dto/user-identity-by-provider-user-id.dto";

export class UserIdentityController {
  @ApiPermission(userIdentityEntity, "list")
  static async listUserIdentities({ page = 1, userId }: ListUserIdentitiesDto) {
    const { data, total } = await userIdentityService.findMany({
      userId,
      page,
    });
    const response = { data, total, page };
    return paginatedResponse<UserIdentityResponseDto>(response);
  }

  static async getUserIdentityByProviderUserId({
    id: identityProviderUserId,
  }: UserIdentityByProviderUserIdDto) {
    const data = await userIdentityService.findByIdentityProviderUserId(
      identityProviderUserId,
    );
    if (!data) {
      throw APIError.notFound("User identity not found");
    }

    return singleResponse<UserIdentityResponseDto>({ data });
  }

  @ApiPermission(userIdentityEntity, "create")
  static async createUserIdentity(userIdentity: CreateUserIdentityDto) {
    const data = await userIdentityService.create(userIdentity);
    return singleResponse<UserIdentityResponseDto>({ data });
  }

  @ApiPermission(userIdentityEntity, "delete")
  static async deleteUserIdentity({ id }: UserIdentityByUserIdDto) {
    const data = await userIdentityService.delete(id);
    if (!data) {
      throw APIError.notFound("User identity not found");
    }

    return noContentResponse();
  }
}
