import { IsUUID } from "@/types/validations";

/**
 * DTO for operations that only need schedule ID (pause, unpause, trigger, delete)
 */
export interface ScheduleActionDto {
  id: string & IsUUID;
}
