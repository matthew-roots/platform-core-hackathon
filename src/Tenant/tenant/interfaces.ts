import { List, StandardService } from "@/_shared/service-interfaces";
import { ListTenantsDto } from "@/Tenant/tenant/dto/list-tenants.dto";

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
