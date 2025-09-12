import { APIError } from "encore.dev/api";
import { getOffset } from "@roots-ai/platform-libraries/utils/utils";
import { prisma, Prisma } from "@/db/connection";
import type { ConfigurationService } from "./configuration.interfaces";
import { ListConfigurationsDto } from "./dto/list-configurations.dto";
import { ConfigurationResponseDto } from "./dto/configuration-response.dto";

const notDeleted = {
  deletedAt: null,
};

// Helper function to validate JSON string
function validateJsonString(value: string): Record<string, any> {
  try {
    const parsed = JSON.parse(value);
    return parsed;
  } catch (error) {
    throw APIError.invalidArgument("value must be valid JSON");
  }
}

export const configurationService: ConfigurationService<ConfigurationResponseDto> =
  {
    findMany: async (
      tenantId,
      { page = 1, projectId }: ListConfigurationsDto,
    ) => {
      const where: Prisma.ConfigurationWhereInput = {
        tenantId,
        ...notDeleted,
      };

      if (projectId) {
        where.projectId = projectId;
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
        tenantId: config.tenantId,
        projectId: config.projectId,
        name: config.name,
        description: config.description,
        value: config.value as Record<string, any>,
        createdAt: config.createdAt,
        updatedAt: config.updatedAt,
      }));

      return {
        data: mappedData,
        total,
      };
    },

    findById: async (tenantId, id) => {
      const configuration = await prisma.configuration.findFirst({
        where: {
          tenantId,
          id,
          ...notDeleted,
        },
      });

      if (!configuration) {
        return null;
      }

      return {
        id: configuration.id,
        tenantId: configuration.tenantId,
        projectId: configuration.projectId,
        name: configuration.name,
        description: configuration.description,
        value: configuration.value as Record<string, any>,
        createdAt: configuration.createdAt,
        updatedAt: configuration.updatedAt,
      };
    },

    create: async (tenantId, userId, data) => {
      // Validate JSON first
      const parsedValue = validateJsonString(data.value);

      const createData: Prisma.ConfigurationCreateInput = {
        id: undefined, // Let Prisma generate UUID
        name: data.name,
        description: data.description,
        value: parsedValue,
        createdBy: userId,
        tenant: {
          connect: { id: tenantId },
        },
        project: {
          connect: {
            projectId: {
              tenantId,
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
          tenantId: configuration.tenantId,
          projectId: configuration.projectId,
          name: configuration.name,
          description: configuration.description,
          value: configuration.value as Record<string, any>,
          createdAt: configuration.createdAt,
          updatedAt: configuration.updatedAt,
        };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
          if (error.code === "P2002") {
            throw APIError.alreadyExists(
              "Configuration with this name already exists for this project",
            );
          }
          if (error.code === "P2003") {
            throw APIError.invalidArgument("Project not found");
          }
        }
        throw error;
      }
    },

    update: async (tenantId, userId, data) => {
      // Validate JSON first
      const parsedValue = validateJsonString(data.value);

      const updateData: Prisma.ConfigurationUpdateInput = {
        name: data.name,
        description: data.description,
        value: parsedValue,
        updatedBy: userId,
      };

      try {
        const configuration = await prisma.configuration.update({
          where: {
            configurationId: {
              tenantId,
              id: data.id,
            },
            ...notDeleted,
          },
          data: updateData,
        });

        return {
          id: configuration.id,
          tenantId: configuration.tenantId,
          projectId: configuration.projectId,
          name: configuration.name,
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
              "Configuration with this name already exists for this project",
            );
          }
        }
        throw error;
      }
    },

    delete: async (tenantId, userId, id) => {
      try {
        await prisma.configuration.update({
          where: {
            configurationId: {
              tenantId,
              id,
            },
            ...notDeleted,
          },
          data: {
            deletedAt: new Date(),
            deletedBy: userId,
          },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
          if (error.code === "P2025") {
            throw APIError.notFound("Configuration not found");
          }
        }
        throw error;
      }
    },
  };
