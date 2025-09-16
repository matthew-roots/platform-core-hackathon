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
  checkTenantAccess,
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
    checkTenantAccess(authData.tenantId);

    if (projectId) {
      checkProjectAccess(projectId);
    }

    const result = await configurationService.findMany(authData.tenantId, {
      page,
      projectId,
      environmentId,
    });

    const response = { data: result.data, total: result.total, page };
    return paginatedResponse<ConfigurationResponseDto>(response);
  }

  @ApiPermission(configurationEntity, "create")
  static async createConfiguration(data: CreateConfigurationDto) {
    const authData = getAuthDataOrThrow();
    checkTenantAccess(authData.tenantId);
    checkProjectAccess(data.projectId);

    const configuration = await configurationService.create(
      authData.tenantId,
      authData.userID,
      data,
    );

    return singleResponse<ConfigurationResponseDto>({ data: configuration });
  }

  @ApiPermission(configurationEntity, "read")
  static async getConfiguration({ id }: ConfigurationByIdDto) {
    const authData = getAuthDataOrThrow();
    checkTenantAccess(authData.tenantId);

    const configuration = await configurationService.findById(
      authData.tenantId,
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
    checkTenantAccess(authData.tenantId);

    // First get the configuration to check project access
    const existingConfig = await configurationService.findById(
      authData.tenantId,
      data.id,
    );
    if (!existingConfig) {
      throw new Error("Configuration not found");
    }

    checkProjectAccess(existingConfig.projectId);

    const configuration = await configurationService.update(
      authData.tenantId,
      authData.userID,
      data,
    );

    return singleResponse<ConfigurationResponseDto>({ data: configuration });
  }

  @ApiPermission(configurationEntity, "delete")
  static async deleteConfiguration({ id }: ConfigurationByIdDto) {
    const authData = getAuthDataOrThrow();
    checkTenantAccess(authData.tenantId);

    // First get the configuration to check project access
    const existingConfig = await configurationService.findById(
      authData.tenantId,
      id,
    );
    if (!existingConfig) {
      throw new Error("Configuration not found");
    }

    checkProjectAccess(existingConfig.projectId);

    await configurationService.delete(authData.tenantId, authData.userID, id);

    return noContentResponse();
  }
}
