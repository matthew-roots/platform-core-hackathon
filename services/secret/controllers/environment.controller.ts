import { APIError, ErrCode } from "encore.dev/api";
import log from "encore.dev/log";
import type { CreateEnvironmentRequestDto } from "../dto/create-environment.dto";
import type { UpdateEnvironmentRequestDto } from "../dto/update-environment.dto";
import type { ListEnvironmentsRequestDto } from "../dto/list-environments.dto";
import type { EnvironmentResponseDto } from "../dto/environment-response.dto";
import type { PaginatedListResponse } from "@roots-ai/platform-types/responses";
import { paginatedResponse } from "@roots-ai/platform-libraries/utils/utils";
import { PER_PAGE } from "@roots-ai/platform-libraries/constants/constants";
import { AzureTableStorageClient } from "../utils/azure-table-client.utils";
import type { EnvironmentEntity } from "../interfaces/azure-table.interfaces";
import { IdGenerator } from "../utils/id-generator.utils";
import { getAuthDataOrThrow } from "@/auth/utils/check-access";

export class EnvironmentController {
  /**
   * Create a new environment
   */
  static async createEnvironment(
    req: CreateEnvironmentRequestDto,
  ): Promise<{ success: boolean; environmentId: string }> {
    try {
      // Extract auth data for organizationId and createdBy
      const authData = getAuthDataOrThrow();
      const organizationId = authData.organizationId;
      const createdBy = authData.userID;

      // Initialize table client
      const tableClient = new AzureTableStorageClient();

      // Validation 1: If environmentId is supplied, validate it as UUID v7 format
      if (req.environmentId && !IdGenerator.isValidUUIDv7(req.environmentId)) {
        throw APIError.invalidArgument(
          "Invalid environmentId format. Must be a valid UUID v7.",
        );
      }

      // Validation 2: Check that the name is unique
      const isNameUnique = await tableClient.isEnvironmentNameUnique(
        organizationId,
        req.name,
      );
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
        PartitionKey: organizationId,
        RowKey: `${organizationId}:${environmentId}`,
        OrganizationId: organizationId,
        EnvironmentId: environmentId,
        Name: req.name,
        CreatedBy: createdBy,
        Description: req.description || "",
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
   * List environments with pagination
   */
  static async listEnvironmentsPaginated(
    req: ListEnvironmentsRequestDto,
  ): Promise<PaginatedListResponse<EnvironmentResponseDto>> {
    try {
      // Extract auth data for organizationId
      const authData = getAuthDataOrThrow();
      const organizationId = authData.organizationId;

      // Initialize table client
      const tableClient = new AzureTableStorageClient();

      // Set default page and validate
      const page = req.page || 1;

      log.info("Listing environments with pagination", {
        page,
        perPage: PER_PAGE,
      });

      const result = await tableClient.listEnvironmentsPaginated(
        organizationId,
        page,
        PER_PAGE,
      );

      const environments = result.environments.map(
        (env): EnvironmentResponseDto => ({
          id: env.EnvironmentId,
          name: env.Name,
          description: env.Description,
          createdBy: env.CreatedBy,
          createdAt: env.CreatedAt,
          updatedAt: null,
          updatedBy: null,
        }),
      );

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

  /**
   * Get a single environment
   */
  static async getEnvironment(
    environmentId: string,
  ): Promise<EnvironmentResponseDto> {
    // Extract auth data for organizationId
    const authData = getAuthDataOrThrow();
    const organizationId = authData.organizationId;

    // Validate environment ID format
    if (!environmentId || environmentId.trim() === "") {
      throw new APIError(ErrCode.InvalidArgument, "Environment ID is required");
    }

    const tableClient = new AzureTableStorageClient();
    const environment = await tableClient.getEnvironment(
      organizationId,
      environmentId,
    );

    if (!environment) {
      throw new APIError(ErrCode.NotFound, "Environment not found");
    }

    // Convert to response DTO
    const response: EnvironmentResponseDto = {
      id: environment.EnvironmentId,
      name: environment.Name,
      description: environment.Description,
      createdBy: environment.CreatedBy,
      createdAt: environment.CreatedAt,
      updatedAt: null,
      updatedBy: null,
    };

    return response;
  }

  /**
   * Update an environment
   */
  static async updateEnvironment(
    environmentId: string,
    dto: UpdateEnvironmentRequestDto,
  ): Promise<EnvironmentResponseDto> {
    // Extract auth data for organizationId
    const authData = getAuthDataOrThrow();
    const organizationId = authData.organizationId;

    // Validate environment ID format
    if (!environmentId || environmentId.trim() === "") {
      throw new APIError(ErrCode.InvalidArgument, "Environment ID is required");
    }

    const tableClient = new AzureTableStorageClient();

    // Check if environment exists
    const existingEnvironment = await tableClient.getEnvironment(
      organizationId,
      environmentId,
    );
    if (!existingEnvironment) {
      throw new APIError(ErrCode.NotFound, "Environment not found");
    }

    // Check name uniqueness if name is being updated
    if (dto.name && dto.name !== existingEnvironment.Name) {
      const nameExists = await tableClient.isEnvironmentNameUnique(
        organizationId,
        dto.name,
      );
      if (!nameExists) {
        throw new APIError(
          ErrCode.AlreadyExists,
          "An environment with this name already exists",
        );
      }
    }

    // Create updated entity
    const updatedEntity: EnvironmentEntity = {
      PartitionKey: existingEnvironment.PartitionKey,
      RowKey: existingEnvironment.RowKey,
      OrganizationId: existingEnvironment.OrganizationId,
      EnvironmentId: existingEnvironment.EnvironmentId,
      Name: dto.name || existingEnvironment.Name,
      Description:
        dto.description !== undefined
          ? dto.description
          : existingEnvironment.Description,
      CreatedBy: existingEnvironment.CreatedBy,
      CreatedAt: existingEnvironment.CreatedAt,
    };

    const result = await tableClient.updateEnvironment(updatedEntity);

    // Convert to response DTO
    const response: EnvironmentResponseDto = {
      id: result.EnvironmentId,
      name: result.Name,
      description: result.Description,
      createdBy: result.CreatedBy,
      createdAt: result.CreatedAt,
      updatedAt: null,
      updatedBy: null,
    };

    return response;
  }

  /**
   * Delete an environment
   */
  static async deleteEnvironment(environmentId: string): Promise<void> {
    // Extract auth data for organizationId
    const authData = getAuthDataOrThrow();
    const organizationId = authData.organizationId;

    // Validate environment ID format
    if (!environmentId || environmentId.trim() === "") {
      throw new APIError(ErrCode.InvalidArgument, "Environment ID is required");
    }

    const tableClient = new AzureTableStorageClient();

    // Check if environment exists
    const existingEnvironment = await tableClient.getEnvironment(
      organizationId,
      environmentId,
    );
    if (!existingEnvironment) {
      throw new APIError(ErrCode.NotFound, "Environment not found");
    }

    await tableClient.deleteEnvironment(organizationId, environmentId);
  }
}
