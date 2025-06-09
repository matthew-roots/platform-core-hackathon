import log from "encore.dev/log";
import { tenantId } from "@/_shared/base-models";
import { getAuthDataOrThrow, getOffset } from "@/_shared/utils";
import { prisma } from "@/Tenant/database";
import type { ProjectService } from "@/Tenant/project/interfaces";
import { CreateProjectDto } from "@/Tenant/project/dto/create-project.dto";
import { ListProjectsDto } from "@/Tenant/project/dto/list-projects.dto";
import { MutateProjectDto } from "@/Tenant/project/dto/mutate-project.dto";
import { ProjectResponseDto } from "@/Tenant/project/dto/project-response.dto";

const notDeleted = {
  deletedAt: null,
};

export const projectService: ProjectService<ProjectResponseDto> = {
  findMany: async (tenantId, { page = 1 }: ListProjectsDto) => {
    const where = {
      tenantId,
      ...notDeleted,
    };

    const [data, total] = await prisma.$transaction([
      prisma.project.findMany({
        where,
        orderBy: { name: "asc" },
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
      where: { projectId: { tenantId, id }, ...notDeleted },
    });
  },

  create: async (tenantId, data: CreateProjectDto) => {
    const authData = getAuthDataOrThrow();

    return await prisma.project.create({
      data: { ...data, tenantId, createdBy: authData.userID },
    });
  },

  update: async (tenantId, id, data: MutateProjectDto) => {
    const authData = getAuthDataOrThrow();

    return await prisma.project.update({
      where: { projectId: { tenantId, id }, ...notDeleted },
      data: { ...data, id, tenantId, updatedBy: authData.userID },
    });
  },

  delete: async (tenantId, id) => {
    const authData = getAuthDataOrThrow();

    return await prisma.project.update({
      where: { projectId: { tenantId, id }, ...notDeleted },
      data: {
        deletedAt: new Date(),
        deletedBy: authData.userID,
      },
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
      },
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
      },
      data: {
        deletedAt: new Date(),
        deletedBy: authData.userID,
      },
    });

    return true;
  },
};
