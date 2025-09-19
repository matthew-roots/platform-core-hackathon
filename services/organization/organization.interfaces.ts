import { List, StandardService } from "@/types/service-interfaces";
import { ListOrganizationsDto } from "./dto/list-organizations.dto";

export interface DecisionTreeCustomer {
  id: string;
  name: string;
}

export interface CreateDecisionTreeCustomerResponse {
  createCustomer: DecisionTreeCustomer;
}

export interface OrganizationService<T> extends StandardService<T> {
  findMany(options: ListOrganizationsDto): Promise<List<T>>;
}
