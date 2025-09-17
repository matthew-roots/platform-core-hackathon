import { Query } from "encore.dev/api";
import { IsUUID } from "@/types/validations";

export interface ScheduleByIdDto {
  id: string & IsUUID;
  includeTemporal?: Query<boolean>;
}
