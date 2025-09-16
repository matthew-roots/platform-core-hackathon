import { api } from "encore.dev/api";
import { ConfigurationController } from "./configuration.controller";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@roots-ai/platform-types/responses";
import type { ListConfigurationsDto } from "./dto/list-configurations.dto";
import type { CreateConfigurationDto } from "./dto/create-configuration.dto";
import type { ConfigurationByIdDto } from "./dto/configuration-by-id.dto";
import type { UpdateConfigurationDto } from "./dto/update-configuration.dto";
import type { ConfigurationResponseDto } from "./dto/configuration-response.dto";

export const listConfigurations = api<
  ListConfigurationsDto,
  PaginatedListResponse<ConfigurationResponseDto>
>(
  { auth: true, expose: true, method: "GET", path: "/configuration" },
  ConfigurationController.listConfigurations,
);

export const createConfiguration = api<
  CreateConfigurationDto,
  SingleResponse<ConfigurationResponseDto>
>(
  { auth: true, expose: true, method: "POST", path: "/configuration" },
  ConfigurationController.createConfiguration,
);

export const getConfiguration = api<
  ConfigurationByIdDto,
  SingleResponse<ConfigurationResponseDto>
>(
  { auth: true, expose: true, method: "GET", path: "/configuration/:id" },
  ConfigurationController.getConfiguration,
);

export const updateConfiguration = api<
  UpdateConfigurationDto,
  SingleResponse<ConfigurationResponseDto>
>(
  { auth: true, expose: true, method: "PATCH", path: "/configuration/:id" },
  ConfigurationController.updateConfiguration,
);

export const deleteConfiguration = api<ConfigurationByIdDto, NoContentResponse>(
  { auth: true, expose: true, method: "DELETE", path: "/configuration/:id" },
  ConfigurationController.deleteConfiguration,
);
