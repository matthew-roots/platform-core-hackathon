// import log from "encore.dev/log";
import { getAuthDataOrThrow, getOffset } from "@/libraries/utils/utils";
import { prisma } from "@/services/db/connection";
import type {
  UserWhereInput,
  UserWhereUniqueInput,
  UserUpdateInput,
  UserOrderByWithRelationInput,
  UserCreateInput,
} from "@/services/db/client/models";
import { UserStatus } from "@/services/db/client/enums";
import type { UserService } from "@/services/identity/backend/types/user.interfaces";
import type { CreateUserDto } from "@/services/identity/backend/dto/create-user.dto";
import type { UpdateUserDto } from "@/services/identity/backend/dto/update-user.dto";
import type { ListUsersDto } from "@/services/identity/backend/dto/list-users.dto";
import type { UserResponseDto } from "@/services/identity/backend/dto/user-response.dto";

// to be replaced with prisma-extension-soft-delete
const notDeleted = {
  deletedAt: null,
};

const userWhere = (id: UserWhereUniqueInput["id"]): UserWhereUniqueInput => ({
  id,
  ...notDeleted,
});

export const userService: UserService<UserResponseDto> = {
  findMany: async ({ page = 1 }: ListUsersDto) => {
    const where: UserWhereInput = {
      ...notDeleted,
    };

    const [data, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: [
          { firstName: "asc" },
          { lastName: "asc" },
        ] satisfies UserOrderByWithRelationInput[],
        ...getOffset(page),
      }),

      prisma.user.count({
        where,
      }),
    ]);

    return {
      data,
      total,
    };
  },

  findById: async (id) => {
    const user = await prisma.user.findUnique({
      where: userWhere(id),
    });

    return user;
  },

  create: async (data: CreateUserDto) => {
    const authData = getAuthDataOrThrow();

    const user = await prisma.user.create({
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        createdBy: authData.userID,
      } satisfies UserCreateInput,
    });

    return user;
  },

  update: async (id, data: UpdateUserDto) => {
    const authData = getAuthDataOrThrow();

    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: userWhere(id),
      });

      if (!existing) {
        return null;
      }

      const updates: UserUpdateInput = {};

      if (data.firstName) {
        updates.firstName = data.firstName;
      }

      if (data.lastName) {
        updates.lastName = data.lastName;
      }

      if (data.email) {
        updates.email = data.email;
      }

      if (
        existing.status === UserStatus.INVITED &&
        data.status === UserStatus.ACTIVE
      ) {
        updates.status = data.status;
        updates.activatedAt = new Date();
      } else {
        // shall we throw error if status change is not allowed?
      }

      const user = await tx.user.update({
        where: userWhere(id),
        data: {
          ...updates,
          updatedBy: authData.userID,
        } satisfies UserUpdateInput,
      });

      return user;
    });

    return user;
  },

  delete: async (id) => {
    const authData = getAuthDataOrThrow();

    const user = await prisma.user.update({
      where: userWhere(id),
      data: {
        status: UserStatus.DEACTIVATED,
        deletedAt: new Date(),
        deletedBy: authData.userID,
      } satisfies UserUpdateInput,
    });

    return user;
  },
};
