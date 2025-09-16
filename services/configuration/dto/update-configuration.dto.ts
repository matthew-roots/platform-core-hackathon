import { CreateConfigurationDto } from "./create-configuration.dto";
import { ConfigurationByIdDto } from "./configuration-by-id.dto";

export type UpdateConfigurationDto = ConfigurationByIdDto &
  Omit<CreateConfigurationDto, "projectId">;
