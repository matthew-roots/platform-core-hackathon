import type { tenantId } from "@roots-ai/platform-types/base-models";
import type { ListConfigurationsDto } from "./dto/list-configurations.dto";
import type { CreateConfigurationDto } from "./dto/create-configuration.dto";
import type { UpdateConfigurationDto } from "./dto/update-configuration.dto";
import type { ConfigurationResponseDto } from "./dto/configuration-response.dto";

export interface ConfigurationService<T = ConfigurationResponseDto> {
  findMany: (
    tenantId: tenantId,
    params: ListConfigurationsDto,
  ) => Promise<{ data: T[]; total: number }>;

  findById: (tenantId: tenantId, id: string) => Promise<T | null>;

  create: (
    tenantId: tenantId,
    userId: string,
    data: CreateConfigurationDto,
  ) => Promise<T>;

  update: (
    tenantId: tenantId,
    userId: string,
    data: UpdateConfigurationDto,
  ) => Promise<T>;

  delete: (tenantId: tenantId, userId: string, id: string) => Promise<void>;
}
