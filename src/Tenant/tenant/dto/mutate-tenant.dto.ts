import { CreateTenantDto } from "./create-tenant.dto";
import { TenantByIdDto } from "./tenant-by-id.dto";

export type MutateTenantDto = TenantByIdDto & CreateTenantDto;
