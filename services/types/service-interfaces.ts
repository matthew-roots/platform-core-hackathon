import { Query } from "encore.dev/api";
import { Max, Min } from "encore.dev/validate";
import { IsUUID } from "./validations";
import { organizationId } from "@roots-ai/platform-types/base-models";

export interface ListDto {
  page?: Query<number & (Min<1> & Max<100>)>;
}

export interface List<T> {
  data: T[];
  total: number;
}

export interface CreateDto {}

export interface UpdateDto {
  id: string & IsUUID;
}

export interface CreateDtoWithOrganizationId {
  organizationId: organizationId & IsUUID;
}

export interface UpdateDtoWithOrganizationId {
  id: string & IsUUID;
  organizationId: organizationId & IsUUID;
}

export interface StandardService<T> {
  findMany(options: ListDto): Promise<List<T>>;
  findById(id: string): Promise<T | null>;
  create(data: Record<string, any>): Promise<T>;
  update(id: string, data: Record<string, any>): Promise<T | null>;
  delete(id: string): Promise<T | null>;
}

export interface StandardServiceWithOrganizationId<T> {
  findMany(organizationId: organizationId, options: ListDto): Promise<List<T>>;
  findById(organizationId: organizationId, id: string): Promise<T | null>;
  create(organizationId: organizationId, data: Record<string, any>): Promise<T>;
  update(
    organizationId: organizationId,
    id: string,
    data: Record<string, any>,
  ): Promise<T | null>;
  delete(organizationId: organizationId, id: string): Promise<T | null>;
}
