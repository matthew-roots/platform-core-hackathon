import { StandardService } from "@/_shared/service-interfaces";
import { CreateUserIdentityDto } from "@/Auth/user-identity/dto/create-user-identity.dto";
import { ListUserIdentitiesDto } from "@/Auth/user-identity/dto/list-user-identities.dto";

type id = string;
type userId = string;

export interface UserIdentityService<T> extends StandardService<T> {
  findMany(query: ListUserIdentitiesDto): Promise<{ data: T[]; total: number }>;
  findById(id: id): Promise<T | null>;
  findByIdentityProviderUserId(
    identityProviderUserId: string,
  ): Promise<T | null>;
  create(data: CreateUserIdentityDto): Promise<T>;
  delete(id: id): Promise<T | null>;
}
