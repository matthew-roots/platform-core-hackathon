import { api } from "encore.dev/api";
import { TenantController } from "@/tenant/tenant.controller";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@roots-ai/platform-types/responses";
import { ListTenantsDto } from "./dto/list-tenants.dto";
import { CreateTenantDto } from "./dto/create-tenant.dto";
import { TenantByIdDto } from "./dto/tenant-by-id.dto";
import { UpdateTenantDto } from "./dto/update-tenant.dto";
import { TenantResponseDto } from "./dto/tenant-response.dto";

export const listTenants = api<
  ListTenantsDto,
  PaginatedListResponse<TenantResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/tenant",
    tags: ["paginated"],
  },
  TenantController.listTenants,
);

export const createTenant = api<
  CreateTenantDto,
  SingleResponse<TenantResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/tenant",
  },
  TenantController.createTenant,
);

export const getTenantById = api<
  TenantByIdDto,
  SingleResponse<TenantResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/tenant/:id",
  },
  TenantController.getTenantById,
);

export const updateTenant = api<
  UpdateTenantDto,
  SingleResponse<TenantResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "PATCH",
    path: "/tenant/:id",
  },
  TenantController.updateTenant,
);

export const deleteTenant = api<TenantByIdDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/tenant/:id",
  },
  TenantController.deleteTenant,
);
