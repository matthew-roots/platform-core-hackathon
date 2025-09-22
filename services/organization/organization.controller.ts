import { ApiPermission } from "@roots-ai/platform-libraries/permissions/decorator";
import {
  platformEntity,
  organizationEntity,
} from "@roots-ai/platform-libraries/permissions/entities";
import { hasPermissionTo } from "@roots-ai/platform-libraries/permissions/has-permission-to";
import {
  singleResponse,
  paginatedResponse,
  noContentResponse,
} from "@roots-ai/platform-libraries/utils/utils";
import {
  getAuthDataOrThrow,
  checkOrganizationAccess,
} from "@/auth/utils/check-access";
import { organizationService } from "@/organization/organization.service";
import { ListOrganizationsDto } from "./dto/list-organizations.dto";
import { CreateOrganizationDto } from "./dto/create-organization.dto";
import { OrganizationByIdDto } from "./dto/organization-by-id.dto";
import { UpdateOrganizationDto } from "./dto/update-organization.dto";
import { OrganizationResponseDto } from "./dto/organization-response.dto";

export class OrganizationController {
  @ApiPermission(organizationEntity, "list")
  static async listOrganizations({ userId, page = 1 }: ListOrganizationsDto) {
    const authData = getAuthDataOrThrow();

    if (!userId || authData.userID !== userId) {
      hasPermissionTo(authData, "admin", platformEntity);
    }

    const { data, total } = await organizationService.findMany({
      userId,
      page,
    });
    const response = { data, total, page };
    return paginatedResponse<OrganizationResponseDto>(response);
  }

  @ApiPermission(organizationEntity, "create")
  static async createOrganization(organization: CreateOrganizationDto) {
    const data = await organizationService.create(organization);
    return singleResponse<OrganizationResponseDto>({ data });
  }

  @ApiPermission(organizationEntity, "read")
  static async getOrganizationById({ id }: OrganizationByIdDto) {
    checkOrganizationAccess(id);

    const data = await organizationService.findById(id);

    return singleResponse<OrganizationResponseDto>({ data });
  }

  @ApiPermission(organizationEntity, "update")
  static async updateOrganization(data: UpdateOrganizationDto) {
    checkOrganizationAccess(data.id);

    const organization = await organizationService.update(data.id, data);

    return singleResponse<OrganizationResponseDto>({ data: organization });
  }

  @ApiPermission(organizationEntity, "delete")
  static async deleteOrganization({ id }: OrganizationByIdDto) {
    checkOrganizationAccess(id);

    await organizationService.delete(id);

    return noContentResponse();
  }
}
