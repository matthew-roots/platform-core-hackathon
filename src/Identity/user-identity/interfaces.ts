import { StandardService, List } from "@/_shared/service-interfaces";
import { CreateUserIdentityDto } from "@/Identity/user-identity/dto/create-user-identity.dto";
import { ListUserIdentitiesDto } from "@/Identity/user-identity/dto/list-user-identities.dto";

type id = string;
type userId = string;

export interface UserIdentityService<T> extends StandardService<T> {
  findMany(options: ListUserIdentitiesDto): Promise<List<T>>;
  findById(id: id): Promise<T | null>;
  findByIdentityProviderUserId(
    identityProviderUserId: string,
  ): Promise<T | null>;
  create(data: CreateUserIdentityDto): Promise<T>;
  delete(id: id): Promise<T | null>;
}
