import { APIError, ErrCode } from "encore.dev/api";
import { getOffset } from "@roots-ai/platform-libraries/utils/utils";
import { prisma, Prisma } from "@/db/connection";
import type { ConfigurationService } from "./configuration.interfaces";
import { ListConfigurationsDto } from "./dto/list-configurations.dto";
import { ConfigurationResponseDto } from "./dto/configuration-response.dto";

const notDeleted = {
  deletedAt: null,
};

export const configurationService: ConfigurationService<ConfigurationResponseDto> =
  {
    findMany: async (
      organizationId,
      { page = 1, projectId, environmentId }: ListConfigurationsDto,
    ) => {
      const where: Prisma.ConfigurationWhereInput = {
        organizationId,
        ...notDeleted,
      };

      if (projectId) {
        where.projectId = projectId;
      }

      if (environmentId) {
        where.environmentId = environmentId;
      }

      const [data, total] = await Promise.all([
        prisma.configuration.findMany({
          where,
          orderBy: { name: "asc" },
          ...getOffset(page),
        }),
        prisma.configuration.count({
          where,
        }),
      ]);

      // Convert Prisma Json type to parsed objects and map to DTO
      const mappedData: ConfigurationResponseDto[] = data.map((config) => ({
        id: config.id,
        organizationId: config.organizationId,
        projectId: config.projectId,
        name: config.name,
        environmentId: config.environmentId,
        description: config.description,
        value: config.value as Record<string, any>,
        createdAt: config.createdAt,
        updatedAt: config.updatedAt,
      }));

      // Return List<T> format as expected by StandardServiceWithOrganizationId
      return {
        data: mappedData,
        total,
      };
    },

    findById: async (organizationId, id) => {
      const configuration = await prisma.configuration.findFirst({
        where: {
          organizationId,
          id,
          ...notDeleted,
        },
      });

      if (!configuration) {
        return null;
      }

      return {
        ...configuration,
        value: configuration.value as Record<string, any>,
      };
    },

    create: async (organizationId, userId, data) => {
      const createData: Prisma.ConfigurationCreateInput = {
        id: undefined, // Let Prisma generate UUID
        name: data.name,
        environmentId: data.environmentId,
        description: data.description,
        value: data.value,
        createdBy: userId,
        organization: {
          connect: { id: organizationId },
        },
        project: {
          connect: {
            projectId: {
              organizationId,
              id: data.projectId,
            },
          },
        },
      };

      try {
        const configuration = await prisma.configuration.create({
          data: createData,
        });

        return {
          id: configuration.id,
          organizationId: configuration.organizationId,
          projectId: configuration.projectId,
          name: configuration.name,
          environmentId: configuration.environmentId,
          description: configuration.description,
          value: configuration.value as Record<string, any>,
          createdAt: configuration.createdAt,
          updatedAt: configuration.updatedAt,
        };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
          if (error.code === "P2002") {
            throw APIError.alreadyExists(
              "Configuration with this name and environment already exists for this project",
            );
          }
          if (error.code === "P2003") {
            throw APIError.invalidArgument("Project not found");
          }
        }
        throw error;
      }
    },

    update: async (organizationId, userId, data) => {
      const updateData: Prisma.ConfigurationUpdateInput = {
        name: data.name,
        environmentId: data.environmentId,
        description: data.description,
        value: data.value,
        updatedBy: userId,
      };

      try {
        const configuration = await prisma.configuration.update({
          where: {
            configurationId: {
              organizationId,
              id: data.id,
            },
            ...notDeleted,
          },
          data: updateData,
        });

        return {
          id: configuration.id,
          organizationId: configuration.organizationId,
          projectId: configuration.projectId,
          name: configuration.name,
          environmentId: configuration.environmentId,
          description: configuration.description,
          value: configuration.value as Record<string, any>,
          createdAt: configuration.createdAt,
          updatedAt: configuration.updatedAt,
        };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
          if (error.code === "P2025") {
            throw APIError.notFound("Configuration not found");
          }
          if (error.code === "P2002") {
            throw APIError.alreadyExists(
              "Configuration with this name and environment already exists for this project",
            );
          }
        }
        throw error;
      }
    },

    delete: async (organizationId, userId, id) => {
      const configuration = await prisma.configuration.findFirst({
        where: {
          id,
          organizationId,
          deletedAt: null,
        },
      });

      if (!configuration) {
        throw new APIError(
          ErrCode.NotFound,
          `Configuration with id: ${id} not found`,
        );
      }

      await prisma.configuration.update({
        where: {
          configurationId: {
            id,
            organizationId,
          },
        },
        data: {
          deletedAt: new Date(),
          deletedBy: userId,
        },
      });
    },
  };
