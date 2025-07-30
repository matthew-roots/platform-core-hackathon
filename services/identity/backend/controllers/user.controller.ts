import { APIError } from "encore.dev/api";
import { userEntity } from "@roots-ai/platform-libraries/permissions/entities";
import { ApiPermission } from "@roots-ai/platform-libraries/permissions/decorator";
import {
  singleResponse,
  paginatedResponse,
  noContentResponse,
} from "@roots-ai/platform-libraries/utils/utils";
import { getAuthDataOrThrow } from "@/auth/backend/utils/check-access";
import { userService } from "@/identity/backend/services/user.service";
import type { UserResponseDto } from "@/identity/backend/dto/user-response.dto";
import type { ListUsersDto } from "@/identity/backend/dto/list-users.dto";
import type { CreateUserDto } from "@/identity/backend/dto/create-user.dto";
import type { UpdateUserDto } from "@/identity/backend/dto/update-user.dto";
import type { UserByIdDto } from "@/identity/backend/dto/user-by-id.dto";
import { hasPermissionTo } from "@roots-ai/platform-libraries/permissions/has-permission-to";

export class UserController {
  @ApiPermission(userEntity, "list")
  static async listUsers({ page = 1 }: ListUsersDto) {
    const { data, total } = await userService.findMany({
      page,
    });

    const response = { data, total, page };
    return paginatedResponse<UserResponseDto>(response);
  }

  @ApiPermission(userEntity, "read")
  static async getUserById({ id }: UserByIdDto) {
    const authData = getAuthDataOrThrow();

    // Always allow users to read their own data
    // but if you are not the owner, must have list permissions
    if (id !== authData.userID) {
      hasPermissionTo(authData, "list", userEntity);
    }

    const data = await userService.findById(id);

    return singleResponse<UserResponseDto>({ data });
  }

  @ApiPermission(userEntity, "create")
  static async createUser(user: CreateUserDto) {
    const data = await userService.create(user);

    return singleResponse<UserResponseDto>({ data });
  }

  @ApiPermission(userEntity, "update")
  static async updateUser(user: UpdateUserDto) {
    const data = await userService.update(user.id, user);

    return singleResponse<UserResponseDto>({ data });
  }

  @ApiPermission(userEntity, "delete")
  static async deleteUser({ id }: UserByIdDto) {
    const data = await userService.delete(id);
    if (!data) {
      throw APIError.notFound("User not found");
    }

    return noContentResponse();
  }
}
