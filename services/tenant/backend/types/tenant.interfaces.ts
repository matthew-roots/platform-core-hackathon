import { List, StandardService } from "@/types/service-interfaces";
import { ListTenantsDto } from "@/services/tenant/backend/dto/list-tenants.dto";

export interface DecisionTreeCustomer {
  id: string;
  name: string;
}

export interface CreateDecisionTreeCustomerResponse {
  createCustomer: DecisionTreeCustomer;
}

export interface TenantService<T> extends StandardService<T> {
  findMany(options: ListTenantsDto): Promise<List<T>>;
}
