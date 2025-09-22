import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import { getOffset } from "@roots-ai/platform-libraries/utils/utils";
import { getAuthDataOrThrow } from "@/auth/utils/check-access";
import { prisma, Prisma } from "@/db/connection";
import type { ProjectService } from "./project.interfaces";
import { CreateProjectDto } from "./dto/create-project.dto";
import { ListProjectsDto } from "./dto/list-projects.dto";
import { UpdateProjectDto } from "./dto/update-project.dto";
import { ProjectResponseDto } from "./dto/project-response.dto";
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
  findMany: async (organizationId, { page = 1, userId }: ListProjectsDto) => {
    const where: ProjectWhereInput = {
      organizationId,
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

    const [data, total] = await Promise.all([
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

  findById: async (organizationId, id) => {
    return await prisma.project.findUnique({
      where: {
        projectId: { organizationId, id },
        ...notDeleted,
      } satisfies ProjectWhereUniqueInput,
    });
  },

  create: async (organizationId, data: CreateProjectDto) => {
    const authData = getAuthDataOrThrow();

    try {
      const project = await prisma.$transaction(async (tx) => {
        const existingProject = await tx.project.findFirst({
          where: {
            organizationId,
            name: data.name,
            ...notDeleted,
          },
        });

        if (existingProject) {
          throw APIError.alreadyExists("Project with this name already exists");
        }

        return await tx.project.create({
          data: {
            ...data,
            organizationId,
            createdBy: authData.userID,
          } satisfies ProjectCreateManyInput,
        });
      });

      return project;
    } catch (error) {
      if (error instanceof APIError) {
        throw error;
      }

      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") {
          // Handle unique constraint violation
          throw APIError.alreadyExists("Project with this name already exists");
        }
      }

      const e = error as Error;
      log.error("Error creating project", {
        cause: e.cause,
        message: e.message,
      });
      throw APIError.internal("Error creating project", e);
    }
  },

  update: async (organizationId, id, data: UpdateProjectDto) => {
    const authData = getAuthDataOrThrow();

    // Check for duplicate project name within the same organization (excluding current project)
    if (data.name) {
      const existingProject = await prisma.project.findFirst({
        where: {
          organizationId,
          name: data.name,
          id: { not: id }, // Exclude the current project
          ...notDeleted,
        },
      });

      if (existingProject) {
        throw APIError.alreadyExists("Project with this name already exists");
      }
    }

    // Check if project exists before updating
    const existingProject = await prisma.project.findUnique({
      where: {
        projectId: { organizationId, id },
        ...notDeleted,
      },
    });

    if (!existingProject) {
      throw APIError.notFound("Project not found");
    }

    return await prisma.project.update({
      where: {
        projectId: { organizationId, id },
        ...notDeleted,
      } satisfies ProjectWhereUniqueInput,
      data: {
        ...data,
        id,
        organizationId,
        updatedBy: authData.userID,
      } satisfies ProjectUncheckedUpdateInput,
    });
  },

  delete: async (organizationId, id) => {
    const authData = getAuthDataOrThrow();

    // Check if project exists before deleting
    const existingProject = await prisma.project.findUnique({
      where: {
        projectId: { organizationId, id },
        ...notDeleted,
      },
    });

    if (!existingProject) {
      throw APIError.notFound("Project not found");
    }

    return await prisma.project.update({
      where: {
        projectId: { organizationId, id },
        ...notDeleted,
      } satisfies ProjectWhereUniqueInput,
      data: {
        deletedAt: new Date(),
        deletedBy: authData.userID,
      } satisfies ProjectUpdateInput,
    });
  },

  addUser: async (organizationId, data) => {
    const authData = getAuthDataOrThrow();

    const { projectId, userId } = data;
    await prisma.projectUser.create({
      data: {
        organizationId,
        projectId,
        userId,
        createdBy: authData.userID,
      } satisfies ProjectUserCreateManyInput,
    });

    return true;
  },

  removeUser: async (organizationId, data) => {
    const authData = getAuthDataOrThrow();

    const { projectId, userId } = data;
    await prisma.projectUser.update({
      where: {
        projectUserId: {
          organizationId,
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
