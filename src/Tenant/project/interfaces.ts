import { Query } from "encore.dev/api";
import { tenantId } from "@/_shared/base-models";
import {
  List,
  ListDto,
  StandardServiceWithTenantId,
} from "@/_shared/service-interfaces";
import { IsUUID } from "@/_shared/validations";
import { UserProjectDto } from "@/Tenant/project/dto/user-project.dto";

export interface ListProjectsDto extends ListDto {
  userId?: Query<string & IsUUID>;
}
export interface ProjectService<T> extends StandardServiceWithTenantId<T> {
  findMany(tenantId: tenantId, options: ListProjectsDto): Promise<List<T>>;
  addUser(tenantId: tenantId, data: UserProjectDto): Promise<boolean>;
  removeUser(tenantId: tenantId, data: UserProjectDto): Promise<boolean>;
}
