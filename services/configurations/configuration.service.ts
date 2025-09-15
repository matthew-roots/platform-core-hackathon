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

// Helper function to validate and trim environment string
function validateEnvironment(environment: string): string {
  const trimmed = environment.trim();
  if (!trimmed) {
    throw APIError.invalidArgument(
      "environment cannot be empty or whitespace only",
    );
  }
  if (trimmed.length > 50) {
    throw APIError.invalidArgument("environment cannot exceed 50 characters");
  }
  return trimmed;
}

export const configurationService: ConfigurationService<ConfigurationResponseDto> =
  {
    findMany: async (
      tenantId,
      { page = 1, projectId, environment }: ListConfigurationsDto,
    ) => {
      const where: Prisma.ConfigurationWhereInput = {
        tenantId,
        ...notDeleted,
      };

      if (projectId) {
        where.projectId = projectId;
      }

      if (environment) {
        where.environment = validateEnvironment(environment);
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
        environment: config.environment,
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
        environment: configuration.environment,
        description: configuration.description,
        value: configuration.value as Record<string, any>,
        createdAt: configuration.createdAt,
        updatedAt: configuration.updatedAt,
      };
    },

    create: async (tenantId, userId, data) => {
      // Validate JSON first
      const parsedValue = validateJsonString(data.value);
      // Validate and trim environment
      const validatedEnvironment = validateEnvironment(data.environment);

      const createData: Prisma.ConfigurationCreateInput = {
        id: undefined, // Let Prisma generate UUID
        name: data.name,
        environment: validatedEnvironment,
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
          environment: configuration.environment,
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

    update: async (tenantId, userId, data) => {
      // Validate JSON first
      const parsedValue = validateJsonString(data.value);
      // Validate and trim environment
      const validatedEnvironment = validateEnvironment(data.environment);

      const updateData: Prisma.ConfigurationUpdateInput = {
        name: data.name,
        environment: validatedEnvironment,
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
          environment: configuration.environment,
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
