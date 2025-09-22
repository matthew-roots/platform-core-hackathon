import { CreateOrganizationDto } from "@/organization/dto/create-organization.dto";
import { OrganizationByIdDto } from "@/organization/dto/organization-by-id.dto";

export type UpdateOrganizationDto = OrganizationByIdDto & CreateOrganizationDto;
