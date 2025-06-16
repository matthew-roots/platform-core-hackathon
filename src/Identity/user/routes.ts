import { api } from "encore.dev/api";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@/_shared/responses";
import { UserController } from "@/Identity/user/controller";
import type { UserResponseDto } from "@/Identity/user/dto/user-response.dto";
import type { ListUsersDto } from "@/Identity/user/dto/list-users.dto";
import type { CreateUserDto } from "@/Identity/user/dto/create-user.dto";
import type { UpdateUserDto } from "@/Identity/user/dto/update-user.dto";
import type { UserByIdDto } from "@/Identity/user/dto/user-by-id.dto";

export const listUsers = api<
  ListUsersDto,
  PaginatedListResponse<UserResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/user",
    tags: ["paginated"],
  },
  UserController.listUsers,
);

export const createUser = api<CreateUserDto, SingleResponse<UserResponseDto>>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/user",
  },
  UserController.createUser,
);

export const getUserById = api<UserByIdDto, SingleResponse<UserResponseDto>>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/user/:id",
  },
  UserController.getUserById,
);

export const updateUser = api<UpdateUserDto, SingleResponse<UserResponseDto>>(
  {
    auth: true,
    expose: true,
    method: "PATCH",
    path: "/user/:id",
  },
  UserController.updateUser,
);

export const deleteUser = api<UserByIdDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/user/:id",
  },
  UserController.deleteUser,
);
