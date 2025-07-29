import { APIError } from "encore.dev/api";
import { ApiPermission } from "@/libraries/permissions/decorator";
import { platformEntity, tenantEntity } from "@/libraries/permissions/entities";
import { hasPermissionTo } from "@/libraries/permissions/has-permission-to";
import {
  singleResponse,
  paginatedResponse,
  checkTenantAccess,
  noContentResponse,
  getAuthDataOrThrow,
} from "@/libraries/utils/utils";
import { tenantService } from "@/services/tenant/backend/services/tenant.service";
import { ListTenantsDto } from "@/services/tenant/backend/dto/list-tenants.dto";
import { CreateTenantDto } from "@/services/tenant/backend/dto/create-tenant.dto";
import { TenantByIdDto } from "@/services/tenant/backend/dto/tenant-by-id.dto";
import { UpdateTenantDto } from "@/services/tenant/backend/dto/update-tenant.dto";
import { TenantResponseDto } from "@/services/tenant/backend/dto/tenant-response.dto";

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

    return singleResponse<TenantResponseDto>({ data });
  }

  @ApiPermission(tenantEntity, "update")
  static async updateTenant(data: UpdateTenantDto) {
    checkTenantAccess(data.id);

    const tenant = await tenantService.update(data.id, data);

    return singleResponse<TenantResponseDto>({ data: tenant });
  }

  @ApiPermission(tenantEntity, "delete")
  static async deleteTenant({ id }: TenantByIdDto) {
    checkTenantAccess(id);

    await tenantService.delete(id);

    return noContentResponse();
  }
}
