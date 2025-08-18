import { CreateTenantDto } from "@/tenant/dto/create-tenant.dto";
import { TenantByIdDto } from "@/tenant/dto/tenant-by-id.dto";

export type UpdateTenantDto = TenantByIdDto & CreateTenantDto;
