import { APIError } from "encore.dev/api";
import { ApiPermission } from "@/_shared/permissions/decorator";
import { platformEntity, tenantEntity } from "@/_shared/entities";
import { hasPermissionTo } from "@/_shared/permissions/has-permission-to";
import {
  singleResponse,
  paginatedResponse,
  checkTenantAccess,
  noContentResponse,
  getAuthDataOrThrow,
} from "@/_shared/utils";
import { tenantService } from "@/Tenant/tenant/service";
import { ListTenantsDto } from "@/Tenant/tenant/dto/list-tenants.dto";
import { CreateTenantDto } from "@/Tenant/tenant/dto/create-tenant.dto";
import { TenantByIdDto } from "@/Tenant/tenant/dto/tenant-by-id.dto";
import { UpdateTenantDto } from "@/Tenant/tenant/dto/update-tenant.dto";
import { TenantResponseDto } from "@/Tenant/tenant/dto/tenant-response.dto";

export class TenantController {
  @ApiPermission(tenantEntity, "list")
  static async listTenants({ userId, page = 1 }: ListTenantsDto) {
    const authData = getAuthDataOrThrow();

    if (!userId || authData.userID !== userId) {
      hasPermissionTo(authData, "admin", platformEntity);
    }

    const { data, total } = await tenantService.findMany({
      userId,
      page,
    });
    const response = { data, total, page };
    return paginatedResponse<TenantResponseDto>(response);
  }

  @ApiPermission(tenantEntity, "create")
  static async createTenant(tenant: CreateTenantDto) {
    const data = await tenantService.create(tenant);
    return singleResponse<TenantResponseDto>({ data });
  }

  @ApiPermission(tenantEntity, "read")
  static async getTenantById({ id }: TenantByIdDto) {
    checkTenantAccess(id);

    const data = await tenantService.findById(id);
    if (!data) {
      throw APIError.notFound("Tenant not found");
    }

    return singleResponse<TenantResponseDto>({ data });
  }

  @ApiPermission(tenantEntity, "update")
  static async updateTenant(data: UpdateTenantDto) {
    checkTenantAccess(data.id);

    const tenant = await tenantService.update(data.id, data);
    if (!tenant) {
      throw APIError.notFound("Tenant not found");
    }

    return singleResponse<TenantResponseDto>({ data: tenant });
  }

  @ApiPermission(tenantEntity, "delete")
  static async deleteTenant({ id }: TenantByIdDto) {
    checkTenantAccess(id);

    const data = await tenantService.delete(id);
    if (!data) {
      throw APIError.notFound("Tenant not found");
    }

    return noContentResponse();
  }
}
