import { api } from "encore.dev/api";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@/types/responses";
import { UserIdentityController } from "@/services/identity/backend/controllers/user-identity.controller";
import type { UserIdentityResponseDto } from "@/services/identity/backend/dto/user-identity-response.dto";
import type { ListUserIdentitiesDto } from "@/services/identity/backend/dto/list-user-identities.dto";
import type { CreateUserIdentityDto } from "@/services/identity/backend/dto/create-user-identity.dto";
import type { UserIdentityByUserIdDto } from "@/services/identity/backend/dto/user-identity-by-user-id.dto";
import type { UserIdentityByProviderUserIdDto } from "@/services/identity/backend/dto/user-identity-by-provider-user-id.dto";

export const listUserIdentities = api<
  ListUserIdentitiesDto,
  PaginatedListResponse<UserIdentityResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/user-identity",
    tags: ["paginated"],
  },
  UserIdentityController.listUserIdentities,
);

export const getUserIdentityByProviderUserId = api<
  UserIdentityByProviderUserIdDto,
  SingleResponse<UserIdentityResponseDto>
>(
  {
    auth: false,
    expose: false,
    method: "GET",
    path: "/user-identity/:userId",
  },
  UserIdentityController.getUserIdentityByProviderUserId,
);

export const createUserIdentity = api<
  CreateUserIdentityDto,
  SingleResponse<UserIdentityResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/user-identity",
  },
  UserIdentityController.createUserIdentity,
);

export const deleteUserIdentity = api<
  UserIdentityByUserIdDto,
  NoContentResponse
>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/user-identity/:userId",
  },
  UserIdentityController.deleteUserIdentity,
);
