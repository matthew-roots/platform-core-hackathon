import { CreateTenantDto } from "@/services/tenant/backend/dto/create-tenant.dto";
import { TenantByIdDto } from "@/services/tenant/backend/dto/tenant-by-id.dto";

export type UpdateTenantDto = TenantByIdDto & CreateTenantDto;
