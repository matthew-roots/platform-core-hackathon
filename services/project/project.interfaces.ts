import { Query } from "encore.dev/api";
import { organizationId } from "@roots-ai/platform-types/base-models";
import {
  List,
  ListDto,
  StandardServiceWithOrganizationId,
} from "@/types/service-interfaces";
import { IsUUID } from "@/types/validations";
import { UserProjectDto } from "./dto/user-project.dto";

export interface ListProjectsDto extends ListDto {
  userId?: Query<string & IsUUID>;
}

export interface ProjectService<T>
  extends StandardServiceWithOrganizationId<T> {
  findMany(
    organizationId: organizationId,
    options: ListProjectsDto,
  ): Promise<List<T>>;
  addUser(
    organizationId: organizationId,
    data: UserProjectDto,
  ): Promise<boolean>;
  removeUser(
    organizationId: organizationId,
    data: UserProjectDto,
  ): Promise<boolean>;
}
