import log from "encore.dev/log";
import { APIError } from "encore.dev/api";
import { getOffset } from "@roots-ai/platform-libraries/utils/utils";
import { getAuthDataOrThrow } from "@/auth/utils/check-access";
import { prisma, Prisma } from "@/db/connection";
import { createDecisionTreeCustomer } from "./utils/organization.utils";
import type { OrganizationService } from "@/organization/organization.interfaces";
import { ListOrganizationsDto } from "./dto/list-organizations.dto";
import { CreateOrganizationDto } from "./dto/create-organization.dto";
import { UpdateOrganizationDto } from "./dto/update-organization.dto";
import { OrganizationResponseDto } from "./dto/organization-response.dto";
import {
  OrganizationCreateInput,
  OrganizationOrderByWithRelationInput,
  OrganizationUpdateInput,
  OrganizationWhereInput,
  OrganizationWhereUniqueInput,
} from "@/db/client/models";

const notDeleted = {
  deletedAt: null,
};

export const organizationService: OrganizationService<OrganizationResponseDto> =
  {
    findMany: async ({ userId, page = 1 }: ListOrganizationsDto) => {
      const where: OrganizationWhereInput = {
        ...notDeleted,
        ...(userId ? { users: { some: { userId } } } : {}),
      };

      const [data, total] = await Promise.all([
        prisma.organization.findMany({
          where,
          orderBy: {
            name: "asc",
          } satisfies OrganizationOrderByWithRelationInput,
          ...getOffset(page),
        }),
        prisma.organization.count(),
      ]);

      return {
        data,
        total,
      };
    },

    findById: async (id) => {
      return await prisma.organization.findUnique({
        where: { id, ...notDeleted } satisfies OrganizationWhereUniqueInput,
      });
    },

    create: async (
      data: CreateOrganizationDto,
    ): Promise<OrganizationResponseDto> => {
      const authData = getAuthDataOrThrow();

      try {
        const organization = await prisma.$transaction(async (tx) => {
          const existing = await tx.organization.findFirst({
            where: {
              name: data.name,
              ...notDeleted,
            } satisfies OrganizationWhereInput,
          });

          if (existing) {
            throw APIError.alreadyExists(
              "Organization with this name already exists",
            );
          }

          const organization = await tx.organization.create({
            data: {
              ...data,
              createdBy: authData.userID,
            } satisfies OrganizationCreateInput,
          });

          await createDecisionTreeCustomer({
            organizationId: organization.id,
            name: organization.name,
          });

          return organization;
        });

        return organization;
      } catch (error) {
        if (error instanceof APIError) {
          throw error;
        }

        if (error instanceof Prisma.PrismaClientKnownRequestError) {
          if (error.code === "P2002") {
            // Handle unique constraint violation
            throw APIError.alreadyExists(
              "Organization with this name already exists",
            );
          }
        }

        const e = error as Error;
        log.error("Error creating organization", {
          cause: e.cause,
          message: e.message,
        });
        throw APIError.internal("Error creating organization", e);
      }
    },

    update: async (id, data: UpdateOrganizationDto) => {
      const authData = getAuthDataOrThrow();

      return _updateIfExists(id, {
        ...data,
        updatedBy: authData.userID,
      } satisfies OrganizationUpdateInput);
    },

    delete: async (id) => {
      const authData = getAuthDataOrThrow();

      return _updateIfExists(id, {
        deletedAt: new Date(),
        deletedBy: authData.userID,
      } satisfies OrganizationUpdateInput);
    },
  };

async function _updateIfExists(
  id: string,
  data: OrganizationUpdateInput,
): Promise<OrganizationResponseDto> {
  try {
    return await prisma.organization.update({
      data,
      where: { id, ...notDeleted } satisfies OrganizationWhereUniqueInput,
    });
  } catch (error: any) {
    if (error.code === "P2025") {
      throw APIError.notFound("Organization not found");
    }

    throw APIError.internal("Error updating organization", error);
  }
}
