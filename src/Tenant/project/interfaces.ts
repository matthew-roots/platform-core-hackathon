import { StandardServiceWithTenantId } from "@/_shared/service-interfaces";
import { tenantId } from "@/_shared/base-models";
import { UserProjectDto } from "@/Tenant/project/dto/user-project.dto";

export interface ProjectService<T> extends StandardServiceWithTenantId<T> {
  addUser(tenantId: tenantId, data: UserProjectDto): Promise<boolean>;
  removeUser(tenantId: tenantId, data: UserProjectDto): Promise<boolean>;
}
