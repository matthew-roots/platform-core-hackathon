import { api } from "encore.dev/api";
import { TenantController } from "@/Tenant/tenant/controller";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@/_shared/responses";
import { ListTenantsDto } from "@/Tenant/tenant/dto/list-tenants.dto";
import { CreateTenantDto } from "@/Tenant/tenant/dto/create-tenant.dto";
import { TenantByIdDto } from "@/Tenant/tenant/dto/tenant-by-id.dto";
import { UpdateTenantDto } from "@/Tenant/tenant/dto/update-tenant.dto";
import { TenantResponseDto } from "@/Tenant/tenant/dto/tenant-response.dto";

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
