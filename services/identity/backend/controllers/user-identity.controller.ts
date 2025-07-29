import { APIError } from "encore.dev/api";
import { userIdentityEntity } from "@/libraries/permissions/entities";
import { ApiPermission } from "@/libraries/permissions/decorator";
import {
  singleResponse,
  paginatedResponse,
  noContentResponse,
} from "@/libraries/utils/utils";
import { userIdentityService } from "@/services/identity/backend/services/user-identity.service";
import type { UserIdentityResponseDto } from "@/services/identity/backend/dto/user-identity-response.dto";
import type { ListUserIdentitiesDto } from "@/services/identity/backend/dto/list-user-identities.dto";
import type { CreateUserIdentityDto } from "@/services/identity/backend/dto/create-user-identity.dto";
import type { UserIdentityByUserIdDto } from "@/services/identity/backend/dto/user-identity-by-user-id.dto";
import type { UserIdentityByProviderUserIdDto } from "@/services/identity/backend/dto/user-identity-by-provider-user-id.dto";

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
    userId: identityProviderUserId,
  }: UserIdentityByProviderUserIdDto) {
    const data = await userIdentityService.findByIdentityProviderUserId(
      identityProviderUserId,
    );

    return singleResponse<UserIdentityResponseDto>({ data });
  }

  @ApiPermission(userIdentityEntity, "create")
  static async createUserIdentity(userIdentity: CreateUserIdentityDto) {
    const data = await userIdentityService.create(userIdentity);
    return singleResponse<UserIdentityResponseDto>({ data });
  }

  @ApiPermission(userIdentityEntity, "delete")
  static async deleteUserIdentity({ userId }: UserIdentityByUserIdDto) {
    const data = await userIdentityService.delete(userId);
    if (!data) {
      throw APIError.notFound("User identity not found");
    }

    return noContentResponse();
  }
}
