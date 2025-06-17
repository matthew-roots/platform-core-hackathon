import { APIError } from "encore.dev/api";
import { ApiPermission } from "@/_shared/permissions/decorator";
import { tenantEntity } from "@/_shared/entities";
import {
  singleResponse,
  paginatedResponse,
  checkTenantAccess,
  noContentResponse,
} from "@/_shared/utils";
import { tenantService } from "@/Tenant/tenant/service";
import { ListTenantsDto } from "@/Tenant/tenant/dto/list-tenants.dto";
import { CreateTenantDto } from "@/Tenant/tenant/dto/create-tenant.dto";
import { TenantByIdDto } from "@/Tenant/tenant/dto/tenant-by-id.dto";
import { UpdateTenantDto } from "@/Tenant/tenant/dto/update-tenant.dto";
import { TenantResponseDto } from "@/Tenant/tenant/dto/tenant-response.dto";

export class TenantController {
  @ApiPermission(tenantEntity, "list")
  static async listTenants({ page = 1 }: ListTenantsDto) {
    const { data, total } = await tenantService.findMany({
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
