import { tenantId } from "@roots-ai/platform-types/base-models";
import {
  List,
  StandardServiceWithTenantId,
} from "@roots-ai/platform-types/service-interfaces";
import { IsUUID } from "@roots-ai/platform-types/validations";
import { ListSchedulesDto } from "./dto/list-schedules.dto";

export interface ScheduleByIdDto {
  id: string & IsUUID;
}

export interface ScheduleService<T> extends StandardServiceWithTenantId<T> {
  findMany(tenantId: tenantId, options: ListSchedulesDto): Promise<List<T>>;
  pause(tenantId: tenantId, id: string): Promise<boolean>;
  unpause(tenantId: tenantId, id: string): Promise<boolean>;
  trigger(tenantId: tenantId, id: string): Promise<boolean>;
  sync(tenantId: tenantId, id: string): Promise<any>;
}
