import { tenantId } from "@/_shared/base-models";
import { getOffset } from "@/_shared/utils";
import { prisma } from "@/Tenant/database";
import type { Project } from "@/Tenant/models";
import { CreateProjectDto } from "@/Tenant/project/dto/create-project.dto";
import { ListProjectsDto } from "@/Tenant/project/dto/list-projects.dto";
import { MutateProjectDto } from "@/Tenant/project/dto/mutate-project.dto";
import { ProjectByIdDto } from "@/Tenant/project/dto/project-by-id.dto";
import { AuthData, getAuthData } from "~encore/auth";

const notDeleted = {
  deletedBy: null,
};

export const ProjectService = {
  findMany: async (tenantId: tenantId, { page = 1 }: ListProjectsDto) => {
    const where = {
      tenantId,
      ...notDeleted,
    };

    const [data, total]: [Project[], number] = await prisma.$transaction([
      prisma.project.findMany({
        where,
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

  findById: async (
    tenantId: tenantId,
    { id }: ProjectByIdDto,
  ): Promise<Project | null> => {
    return await prisma.project.findUnique({
      where: { projectId: { id, tenantId }, ...notDeleted },
    });
  },

  create: async (
    tenantId: tenantId,
    data: CreateProjectDto,
  ): Promise<Project> => {
    const authData: AuthData = getAuthData();

    return await prisma.project.create({
      data: { ...data, tenantId, createdBy: authData.userID },
    });
  },

  update: async (
    tenantId: tenantId,
    { id }: ProjectByIdDto,
    data: MutateProjectDto,
  ): Promise<Project> => {
    const authData: AuthData = getAuthData();

    return await prisma.project.update({
      where: { projectId: { id, tenantId }, ...notDeleted },
      data: { ...data, id, tenantId, updatedBy: authData.userID },
    });
  },

  delete: async (
    tenantId: tenantId,
    { id }: ProjectByIdDto,
  ): Promise<Project> => {
    const authData: AuthData = getAuthData();

    return await prisma.project.update({
      where: { projectId: { id, tenantId }, ...notDeleted },
      data: {
        deletedAt: new Date(),
        deletedBy: authData.userID,
      },
    });
  },
};
