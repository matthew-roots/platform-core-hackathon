import { CreateTenantDto } from "@/Tenant/tenant/dto/create-tenant.dto";
import { TenantByIdDto } from "@/Tenant/tenant/dto/tenant-by-id.dto";

export type UpdateTenantDto = TenantByIdDto & CreateTenantDto;
