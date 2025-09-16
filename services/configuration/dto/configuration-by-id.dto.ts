import { UpdateDto } from "@/types/service-interfaces";

export interface ConfigurationByIdDto extends UpdateDto {
  // UpdateDto already provides id: string & IsUUID
}
