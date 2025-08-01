import { api } from "encore.dev/api";
import { TenantController } from "@/tenant/backend/controllers/tenant.controller";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@roots-ai/platform-types/responses";
import { ListTenantsDto } from "@/tenant/backend/dto/list-tenants.dto";
import { CreateTenantDto } from "@/tenant/backend/dto/create-tenant.dto";
import { TenantByIdDto } from "@/tenant/backend/dto/tenant-by-id.dto";
import { UpdateTenantDto } from "@/tenant/backend/dto/update-tenant.dto";
import { TenantResponseDto } from "@/tenant/backend/dto/tenant-response.dto";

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
