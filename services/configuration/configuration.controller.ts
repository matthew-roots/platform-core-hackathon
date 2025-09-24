import { configurationEntity } from "@roots-ai/platform-libraries/permissions/entities";
import { ApiPermission } from "@roots-ai/platform-libraries/permissions/decorator";
import {
  singleResponse,
  paginatedResponse,
  noContentResponse,
} from "@roots-ai/platform-libraries/utils/utils";
import {
  getAuthDataOrThrow,
  checkProjectAccess,
  checkOrganizationAccess,
} from "@/auth/utils/check-access";
import { configurationService } from "./configuration.service";
import { CreateConfigurationDto } from "./dto/create-configuration.dto";
import { ListConfigurationsDto } from "./dto/list-configurations.dto";
import { UpdateConfigurationDto } from "./dto/update-configuration.dto";
import { ConfigurationByIdDto } from "./dto/configuration-by-id.dto";
import { ConfigurationResponseDto } from "./dto/configuration-response.dto";

export class ConfigurationController {
  @ApiPermission(configurationEntity, "list")
  static async listConfigurations({
    page = 1,
    projectId,
    environmentId,
  }: ListConfigurationsDto) {
    const authData = getAuthDataOrThrow();
    checkOrganizationAccess(authData.organizationId);

    if (projectId) {
      checkProjectAccess(projectId);
    }

    const result = await configurationService.findMany(
      authData.organizationId,
      {
        page,
        projectId,
        environmentId,
      },
    );

    const response = { data: result.data, total: result.total, page };
    return paginatedResponse<ConfigurationResponseDto>(response);
  }

  @ApiPermission(configurationEntity, "create")
  static async createConfiguration(data: CreateConfigurationDto) {
    const authData = getAuthDataOrThrow();
    checkOrganizationAccess(authData.organizationId);
    checkProjectAccess(data.projectId);

    const configuration = await configurationService.create(
      authData.organizationId,
      authData.userID,
      data,
    );

    return singleResponse<ConfigurationResponseDto>({ data: configuration });
  }

  @ApiPermission(configurationEntity, "read")
  static async getConfiguration({ id }: ConfigurationByIdDto) {
    const authData = getAuthDataOrThrow();
    checkOrganizationAccess(authData.organizationId);

    const configuration = await configurationService.findById(
      authData.organizationId,
      id,
    );

    if (!configuration) {
      throw new Error("Configuration not found");
    }

    // Check if user has access to the project this configuration belongs to
    checkProjectAccess(configuration.projectId);

    return singleResponse<ConfigurationResponseDto>({ data: configuration });
  }

  @ApiPermission(configurationEntity, "update")
  static async updateConfiguration(data: UpdateConfigurationDto) {
    const authData = getAuthDataOrThrow();
    checkOrganizationAccess(authData.organizationId);

    // First get the configuration to check project access
    const existingConfig = await configurationService.findById(
      authData.organizationId,
      data.id,
    );
    if (!existingConfig) {
      throw new Error("Configuration not found");
    }

    checkProjectAccess(existingConfig.projectId);

    const configuration = await configurationService.update(
      authData.organizationId,
      authData.userID,
      data,
    );

    return singleResponse<ConfigurationResponseDto>({ data: configuration });
  }

  @ApiPermission(configurationEntity, "delete")
  static async deleteConfiguration({ id }: ConfigurationByIdDto) {
    const authData = getAuthDataOrThrow();
    checkOrganizationAccess(authData.organizationId);

    // First get the configuration to check project access
    const existingConfig = await configurationService.findById(
      authData.organizationId,
      id,
    );
    if (!existingConfig) {
      throw new Error("Configuration not found");
    }

    checkProjectAccess(existingConfig.projectId);

    await configurationService.delete(
      authData.organizationId,
      authData.userID,
      id,
    );

    return noContentResponse();
  }
}
