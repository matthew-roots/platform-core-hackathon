import { organizationId } from "@roots-ai/platform-types/base-models";
import {
  List,
  StandardServiceWithOrganizationId,
} from "@/types/service-interfaces";
import { ListSchedulesDto } from "./dto/list-schedules.dto";

export interface ScheduleService<T>
  extends StandardServiceWithOrganizationId<T> {
  findMany(
    organizationId: organizationId,
    options: ListSchedulesDto,
  ): Promise<List<T>>;
  pause(organizationId: organizationId, id: string): Promise<boolean>;
  unpause(organizationId: organizationId, id: string): Promise<boolean>;
  trigger(organizationId: organizationId, id: string): Promise<boolean>;
  sync(organizationId: organizationId, id: string): Promise<any>;
}
