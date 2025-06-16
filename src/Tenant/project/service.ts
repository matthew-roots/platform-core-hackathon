import log from "encore.dev/log";
import { getAuthDataOrThrow, getOffset } from "@/_shared/utils";
import { prisma } from "@/db/connection";
import type { ProjectService } from "@/Tenant/project/interfaces";
import { CreateProjectDto } from "@/Tenant/project/dto/create-project.dto";
import { ListProjectsDto } from "@/Tenant/project/dto/list-projects.dto";
import { MutateProjectDto } from "@/Tenant/project/dto/update-project.dto";
import { ProjectResponseDto } from "@/Tenant/project/dto/project-response.dto";
import {
  ProjectCreateManyInput,
  ProjectOrderByWithRelationInput,
  ProjectUncheckedUpdateInput,
  ProjectUpdateInput,
  ProjectUserCreateManyInput,
  ProjectUserUpdateInput,
  ProjectUserWhereUniqueInput,
  ProjectWhereInput,
  ProjectWhereUniqueInput,
} from "@/db/client/models";

const notDeleted = {
  deletedAt: null,
};

export const projectService: ProjectService<ProjectResponseDto> = {
  findMany: async (tenantId, { page = 1, userId }: ListProjectsDto) => {
    const where: ProjectWhereInput = {
      tenantId,
      ...notDeleted,
    };

    if (userId) {
      where.users = {
        some: {
          userId,
          ...notDeleted,
        },
      };
    }

    const [data, total] = await prisma.$transaction([
      prisma.project.findMany({
        where,
        orderBy: { name: "asc" } satisfies ProjectOrderByWithRelationInput,
        ...getOffset(page),
      }),
      prisma.project.count({
        where,
      }),
    ]);

    return {
      data,
      total,
    };
  },

  findById: async (tenantId, id) => {
    return await prisma.project.findUnique({
      where: {
        projectId: { tenantId, id },
        ...notDeleted,
      } satisfies ProjectWhereUniqueInput,
    });
  },

  create: async (tenantId, data: CreateProjectDto) => {
    const authData = getAuthDataOrThrow();

    return await prisma.project.create({
      data: {
        ...data,
        tenantId,
        createdBy: authData.userID,
      } satisfies ProjectCreateManyInput,
    });
  },

  update: async (tenantId, id, data: MutateProjectDto) => {
    const authData = getAuthDataOrThrow();

    return await prisma.project.update({
      where: {
        projectId: { tenantId, id },
        ...notDeleted,
      } satisfies ProjectWhereUniqueInput,
      data: {
        ...data,
        id,
        tenantId,
        updatedBy: authData.userID,
      } satisfies ProjectUncheckedUpdateInput,
    });
  },

  delete: async (tenantId, id) => {
    const authData = getAuthDataOrThrow();

    return await prisma.project.update({
      where: {
        projectId: { tenantId, id },
        ...notDeleted,
      } satisfies ProjectWhereUniqueInput,
      data: {
        deletedAt: new Date(),
        deletedBy: authData.userID,
      } satisfies ProjectUpdateInput,
    });
  },

  addUser: async (tenantId, data) => {
    const authData = getAuthDataOrThrow();

    const { projectId, userId } = data;
    const assignments = await prisma.projectUser.create({
      data: {
        tenantId,
        projectId,
        userId,
        createdBy: authData.userID,
      } satisfies ProjectUserCreateManyInput,
    });

    return true;
  },

  removeUser: async (tenantId, data) => {
    const authData = getAuthDataOrThrow();

    const { projectId, userId } = data;
    await prisma.projectUser.update({
      where: {
        projectUserId: {
          tenantId,
          projectId,
          userId,
        },
        ...notDeleted,
      } satisfies ProjectUserWhereUniqueInput,
      data: {
        deletedAt: new Date(),
        deletedBy: authData.userID,
      } satisfies ProjectUserUpdateInput,
    });

    return true;
  },
};
