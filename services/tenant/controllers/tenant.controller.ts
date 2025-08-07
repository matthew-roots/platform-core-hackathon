import { ApiPermission } from "@roots-ai/platform-libraries/permissions/decorator";
import {
  platformEntity,
  tenantEntity,
} from "@roots-ai/platform-libraries/permissions/entities";
import { hasPermissionTo } from "@roots-ai/platform-libraries/permissions/has-permission-to";
import {
  singleResponse,
  paginatedResponse,
  noContentResponse,
} from "@roots-ai/platform-libraries/utils/utils";
import {
  getAuthDataOrThrow,
  checkTenantAccess,
} from "@/auth/utils/check-access";
import { tenantService } from "@/tenant/services/tenant.service";
import { ListTenantsDto } from "@/tenant/dto/list-tenants.dto";
import { CreateTenantDto } from "@/tenant/dto/create-tenant.dto";
import { TenantByIdDto } from "@/tenant/dto/tenant-by-id.dto";
import { UpdateTenantDto } from "@/tenant/dto/update-tenant.dto";
import { TenantResponseDto } from "@/tenant/dto/tenant-response.dto";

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
