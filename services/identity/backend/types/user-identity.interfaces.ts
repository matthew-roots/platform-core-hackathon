import { StandardService, List } from "@/types/service-interfaces";
import { CreateUserIdentityDto } from "@/services/identity/backend/dto/create-user-identity.dto";
import { ListUserIdentitiesDto } from "@/services/identity/backend/dto/list-user-identities.dto";

type id = string;

export interface UserIdentityService<T> extends StandardService<T> {
  findMany(options: ListUserIdentitiesDto): Promise<List<T>>;
  findById(id: id): Promise<T | null>;
  findByIdentityProviderUserId(
    identityProviderUserId: string,
  ): Promise<T | null>;
  create(data: CreateUserIdentityDto): Promise<T>;
  delete(id: id): Promise<T | null>;
}
