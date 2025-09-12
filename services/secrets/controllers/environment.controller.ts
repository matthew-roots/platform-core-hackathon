import { APIError } from "encore.dev/api";
import log from "encore.dev/log";
import type {
  CreateEnvironmentRequestDto,
  ListEnvironmentsRequestDto,
  EnvironmentResponseDto,
} from "../dto/api-types.dto";
import type { PaginatedListResponse } from "@roots-ai/platform-types/responses";
import { paginatedResponse } from "@roots-ai/platform-libraries/utils/utils";
import { PER_PAGE } from "@roots-ai/platform-libraries/constants/constants";
import { AzureTableStorageClient } from "../utils/azure-table-client.utils";
import { IdGenerator } from "../utils/id-generator.utils";

export class EnvironmentController {
  /**
   * Create a new environment
   */
  static async createEnvironment(
    req: CreateEnvironmentRequestDto,
  ): Promise<{ success: boolean; environmentId: string }> {
    try {
      // Initialize table client
      const tableClient = new AzureTableStorageClient();

      // Validation 1: If environmentId is supplied, validate it as UUID v7 format
      if (req.environmentId && !IdGenerator.isValidUUIDv7(req.environmentId)) {
        throw APIError.invalidArgument(
          "Invalid environmentId format. Must be a valid UUID v7.",
        );
      }

      // Validation 2: Check that the name is unique
      const isNameUnique = await tableClient.isEnvironmentNameUnique(req.name);
      if (!isNameUnique) {
        throw APIError.invalidArgument(
          `Environment name '${req.name}' already exists. Please choose a different name.`,
        );
      }

      // Generate UUID v7 if environmentId not provided
      const environmentId =
        req.environmentId || IdGenerator.generateEnvironmentId();

      log.info("Creating environment", {
        environmentId,
      });

      await tableClient.createEnvironment({
        PartitionKey: "ENV",
        RowKey: environmentId,
        Name: req.name,
        CreatedBy: req.createdBy,
        CreatedAt: new Date(),
      });

      log.info("Environment created successfully", {
        environmentId,
      });

      return {
        success: true,
        environmentId,
      };
    } catch (error) {
      // Re-throw APIErrors (like validation errors) as-is
      if (error instanceof APIError) {
        throw error;
      }

      const e = error as Error;
      log.error("Failed to create environment", {
        environmentId: req.environmentId,
        error: e.message,
      });
      throw APIError.internal("Failed to create environment", e);
    }
  }

  /**
   * List all environments
   */
  static async listEnvironments(): Promise<{
    environments: Array<{
      environmentId: string;
      name: string;
      description?: string;
      createdBy: string;
      createdAt: string;
    }>;
  }> {
    try {
      // Initialize table client
      const tableClient = new AzureTableStorageClient();

      log.info("Listing environments");

      const environments = await tableClient.listEnvironments();

      const result = environments.map((env) => ({
        environmentId: env.RowKey,
        name: env.Name,
        description: env.Description,
        createdBy: env.CreatedBy,
        createdAt: env.CreatedAt.toISOString(),
      }));

      log.info("Environments listed successfully", {
        count: result.length,
      });

      return {
        environments: result,
      };
    } catch (error) {
      const e = error as Error;
      log.error("Failed to list environments", {
        error: e.message,
      });
      throw APIError.internal("Failed to list environments", e);
    }
  }

  /**
   * List environments with pagination
   */
  static async listEnvironmentsPaginated(
    req: ListEnvironmentsRequestDto,
  ): Promise<PaginatedListResponse<EnvironmentResponseDto>> {
    try {
      // Initialize table client
      const tableClient = new AzureTableStorageClient();

      // Set default page and validate
      const page = req.page || 1;

      log.info("Listing environments with pagination", {
        page,
        perPage: PER_PAGE,
      });

      const result = await tableClient.listEnvironmentsPaginated(
        page,
        PER_PAGE,
      );

      const environments = result.environments.map((env) => ({
        environmentId: env.RowKey,
        name: env.Name,
        description: env.Description,
        createdBy: env.CreatedBy,
        createdAt: env.CreatedAt.toISOString(),
      }));

      log.info("Environments listed successfully with pagination", {
        count: environments.length,
        total: result.total,
        page,
      });

      return paginatedResponse<EnvironmentResponseDto>({
        data: environments,
        total: result.total,
        page,
      });
    } catch (error) {
      const e = error as Error;
      log.error("Failed to list environments with pagination", {
        error: e.message,
      });
      throw APIError.internal("Failed to list environments", e);
    }
  }
}
