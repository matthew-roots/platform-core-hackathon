import { Query } from "encore.dev/api";
import { Max, Min } from "encore.dev/validate";
import { IsUUID } from "./validations";
import { tenantId } from "@roots-ai/platform-types/base-models";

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

export interface CreateDtoWithTenantId {
  tenantId: tenantId & IsUUID;
}

export interface UpdateDtoWithTenantId {
  id: string & IsUUID;
  tenantId: tenantId & IsUUID;
}

export interface StandardService<T> {
  findMany(options: ListDto): Promise<List<T>>;
  findById(id: string): Promise<T | null>;
  create(data: Record<string, any>): Promise<T>;
  update(id: string, data: Record<string, any>): Promise<T | null>;
  delete(id: string): Promise<T | null>;
}

export interface StandardServiceWithTenantId<T> {
  findMany(tenantId: tenantId, options: ListDto): Promise<List<T>>;
  findById(tenantId: tenantId, id: string): Promise<T | null>;
  create(tenantId: tenantId, data: Record<string, any>): Promise<T>;
  update(
    tenantId: tenantId,
    id: string,
    data: Record<string, any>,
  ): Promise<T | null>;
  delete(tenantId: tenantId, id: string): Promise<T | null>;
}
