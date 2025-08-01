import { CreateTenantDto } from "@/tenant/backend/dto/create-tenant.dto";
import { TenantByIdDto } from "@/tenant/backend/dto/tenant-by-id.dto";

export type UpdateTenantDto = TenantByIdDto & CreateTenantDto;
