import { api } from "encore.dev/api";
import { OrganizationController } from "@/organization/organization.controller";
import type {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@roots-ai/platform-types/responses";
import { ListOrganizationsDto } from "./dto/list-organizations.dto";
import { CreateOrganizationDto } from "./dto/create-organization.dto";
import { OrganizationByIdDto } from "./dto/organization-by-id.dto";
import { UpdateOrganizationDto } from "./dto/update-organization.dto";
import { OrganizationResponseDto } from "./dto/organization-response.dto";

export const listOrganizations = api<
  ListOrganizationsDto,
  PaginatedListResponse<OrganizationResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/organization",
    tags: ["paginated"],
  },
  OrganizationController.listOrganizations,
);

export const createOrganization = api<
  CreateOrganizationDto,
  SingleResponse<OrganizationResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "POST",
    path: "/organization",
  },
  OrganizationController.createOrganization,
);

export const getOrganizationById = api<
  OrganizationByIdDto,
  SingleResponse<OrganizationResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "GET",
    path: "/organization/:id",
  },
  OrganizationController.getOrganizationById,
);

export const updateOrganization = api<
  UpdateOrganizationDto,
  SingleResponse<OrganizationResponseDto>
>(
  {
    auth: true,
    expose: true,
    method: "PATCH",
    path: "/organization/:id",
  },
  OrganizationController.updateOrganization,
);

export const deleteOrganization = api<OrganizationByIdDto, NoContentResponse>(
  {
    auth: true,
    expose: true,
    method: "DELETE",
    path: "/organization/:id",
  },
  OrganizationController.deleteOrganization,
);
