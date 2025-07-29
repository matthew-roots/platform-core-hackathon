import { Query } from "encore.dev/api";
import { tenantId } from "@/types/base-models";
import {
  List,
  ListDto,
  StandardServiceWithTenantId,
} from "@/types/service-interfaces";
import { IsUUID } from "@/types/validations";
import { UserProjectDto } from "@/services/tenant/backend/dto/user-project.dto";

export interface ListProjectsDto extends ListDto {
  userId?: Query<string & IsUUID>;
}
export interface ProjectService<T> extends StandardServiceWithTenantId<T> {
  findMany(tenantId: tenantId, options: ListProjectsDto): Promise<List<T>>;
  addUser(tenantId: tenantId, data: UserProjectDto): Promise<boolean>;
  removeUser(tenantId: tenantId, data: UserProjectDto): Promise<boolean>;
}
