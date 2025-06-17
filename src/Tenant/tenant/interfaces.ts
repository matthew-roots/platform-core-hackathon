import { StandardService } from "@/_shared/service-interfaces";

export interface DecisionTreeCustomer {
  id: string;
  name: string;
}

export interface CreateDecisionTreeCustomerResponse {
  createCustomer: DecisionTreeCustomer;
}

export interface TenantService<T> extends StandardService<T> {}
