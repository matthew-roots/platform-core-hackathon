import { StandardServiceWithTenantId } from "@/_shared/service-interfaces";
import { tenantId } from "@/_shared/base-models";
import { UserProjectsDto } from "@/Tenant/project/dto/user-projects.dto";

export interface ProjectService<T> extends StandardServiceWithTenantId<T> {
  addUser(tenantId: tenantId, data: UserProjectsDto): Promise<boolean>;
  removeUser(tenantId: tenantId, data: UserProjectsDto): Promise<boolean>;
}
