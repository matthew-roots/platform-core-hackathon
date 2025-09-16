import type { tenantId } from "@roots-ai/platform-types/base-models";
import type { ListConfigurationsDto } from "./dto/list-configurations.dto";
import type { CreateConfigurationDto } from "./dto/create-configuration.dto";
import type { UpdateConfigurationDto } from "./dto/update-configuration.dto";
import type { ConfigurationResponseDto } from "./dto/configuration-response.dto";
import type {
  StandardServiceWithTenantId,
  List,
} from "@/types/service-interfaces";
import { IsUUID } from "@/types/validations";

export interface ConfigurationService<T = ConfigurationResponseDto>
  extends Omit<
    StandardServiceWithTenantId<T>,
    "findMany" | "create" | "update" | "delete"
  > {
  // Override findMany to use specific DTO
  findMany: (
    tenantId: tenantId,
    params: ListConfigurationsDto,
  ) => Promise<List<T>>;

  // Override create to include userId parameter
  create: (
    tenantId: tenantId,
    userId: string & IsUUID,
    data: CreateConfigurationDto,
  ) => Promise<T>;

  // Override update to include userId parameter
  update: (
    tenantId: tenantId,
    userId: string & IsUUID,
    data: UpdateConfigurationDto,
  ) => Promise<T>;

  // Override delete to include userId parameter and return void
  delete: (
    tenantId: tenantId,
    userId: string & IsUUID,
    id: string & IsUUID,
  ) => Promise<void>;
}
