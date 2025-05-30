import { api, APIError } from "encore.dev/api";
import { hasPermissionTo } from "@/_shared/has-permission-to";
import { tenantEntity } from "@/_shared/entities";
import type {
  SingleResponse,
  PaginatedListResponse,
} from "@/_shared/responses";
import {
  getAuthDataOrThrow,
  singleResponse,
  paginatedResponse,
} from "@/_shared/utils";
import type { Tenant } from "@/Tenant/models";
import { TenantService } from "@/Tenant/tenant/service";
import { ListTenantsDto } from "@/Tenant/tenant/dto/list-tenants.dto";
import { CreateTenantDto } from "@/Tenant/tenant/dto/create-tenant.dto";
import { TenantByIdDto } from "@/Tenant/tenant/dto/tenant-by-id.dto";
import { MutateTenantDto } from "@/Tenant/tenant/dto/mutate-tenant.dto";

export const listTenants = api<ListTenantsDto, PaginatedListResponse<Tenant>>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/tenant",
    tags: ["paginated"],
  },
  async ({ page = 1 }) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "list", tenantEntity);

    const { data, total } = await TenantService.findMany({
      page,
    });
    const response = { data, total, page };
    return paginatedResponse<Tenant>(response);
  },
);

export const createTenant = api<CreateTenantDto, SingleResponse<Tenant>>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/tenant",
  },
  async (tenant) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "create", tenantEntity);

    const data = await TenantService.create(tenant);
    return singleResponse<Tenant>({ data });
  },
);

export const getTenantById = api<TenantByIdDto, SingleResponse<Tenant>>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/tenant/:id",
  },
  async ({ id }) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "view", tenantEntity);

    if (id !== authData.tenantId) {
      throw APIError.permissionDenied(
        "You are not allowed to access this tenant",
      );
    }

    const data = await TenantService.findById(id);
    if (!data) {
      throw APIError.notFound("Tenant not found");
    }

    return singleResponse<Tenant>({ data });
  },
);

export const updateTenant = api<MutateTenantDto, SingleResponse<Tenant>>(
  {
    auth: true,
    expose: true,
    method: "PATCH",
    path: "/tenant/:id",
  },
  async (tenant) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "edit", tenantEntity);

    if (tenant.id !== authData.tenantId) {
      throw APIError.permissionDenied(
        "You are not allowed to access this tenant",
      );
    }

    const data = await TenantService.update(tenant.id, tenant);
    if (!data) {
      throw APIError.notFound("Tenant not found");
    }

    return singleResponse<Tenant>({ data });
  },
);

export const deleteTenant = api<TenantByIdDto, SingleResponse<Tenant>>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/tenant/:id",
  },
  async ({ id }) => {
    const authData = getAuthDataOrThrow();

    hasPermissionTo(authData, "delete", tenantEntity);

    if (id !== authData.tenantId) {
      throw APIError.permissionDenied(
        "You are not allowed to access this tenant",
      );
    }

    const data = await TenantService.delete(id);
    if (!data) {
      throw APIError.notFound("Tenant not found");
    }

    return singleResponse<Tenant>({ data });
  },
);
