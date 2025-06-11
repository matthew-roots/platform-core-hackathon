import log from "encore.dev/log";
import { Auth } from "~encore/clients";
import { getAuthDataOrThrow, getOffset, omitMetadata } from "@/_shared/utils";
import { prisma } from "@/db/connection";
import type {
  UserWhereInput,
  UserWhereUniqueInput,
  UserUpdateInput,
  UserOrderByWithRelationInput,
  UserCreateInput,
} from "@/db/client/models";
import { UserStatus } from "@/db/client/enums";
import type { UserService } from "@/Auth/user/interfaces";
import type { CreateUserDto } from "@/Auth/user/dto/create-user.dto";
import type { UpdateUserDto } from "@/Auth/user/dto/update-user.dto";
import type { ListUsersDto } from "@/Auth/user/dto/list-users.dto";
import type { UserResponseDto } from "@/Auth/user/dto/user-response.dto";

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

    const [data, total] = await prisma.$transaction([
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

    if (!user) {
      log.warn(`User with id ${id} not found`);
      return null;
    }

    const [{ data: roles }, { data: permissions }] = await Promise.all([
      Auth.listRoles({ userId: id }),
      Auth.listPermissions({ userId: id }),
    ]);

    return {
      ...user,
      // emails: flattenEmails(user.emails),
      permissions: permissions.map((p) => omitMetadata(p)),
      roles: roles.map((r) => omitMetadata(r)),
    };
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
