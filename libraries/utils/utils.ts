import { APIError } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import { OmitMetadata, tenantId } from "@/types/base-models";
import {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@/types/responses";
import { PER_PAGE } from "@/libraries/constants/constants";

export function checkTenantAccess(tenantId: tenantId) {
  const authData = getAuthDataOrThrow();

  if (tenantId !== authData.tenantId) {
    throw APIError.permissionDenied(
      "You are not allowed to access this tenant",
    );
  }
}

export function checkProjectAccess(projectId: string) {
  const authData = getAuthDataOrThrow();

  if (!authData.projectIds.includes(projectId)) {
    throw APIError.permissionDenied(
      "You are not allowed to access this project",
    );
  }
}

export const getAuthDataOrThrow = () => {
  const authData = getAuthData();
  if (!authData) {
    throw APIError.unauthenticated("Authentication required");
  }
  return authData;
};

export const getOffset = (pageNumber: number, perPage: number = PER_PAGE) => {
  return {
    take: perPage,
    skip: perPage * (pageNumber - 1),
  };
};

export function omitMetadata<T extends Record<string, any>>(
  obj: T,
): OmitMetadata<T> {
  const {
    createdAt,
    createdBy,
    updatedAt,
    updatedBy,
    deletedAt,
    deletedBy,
    ...clean
  } = obj;
  return clean as OmitMetadata<T>;
}

export function singleResponse<T>({
  data,
}: {
  data: T | null;
}): SingleResponse<T> {
  if (!data) {
    throw APIError.notFound("Not found");
  }

  return {
    data,
  };
}

export function paginatedResponse<T>({
  data,
  total,
  page,
}: {
  data: T[];
  total: number;
  page: number;
}): PaginatedListResponse<T> {
  return {
    data,
    meta: {
      total,
      perPage: PER_PAGE,
      page,
    },
    links: {
      // next: null,
      // prev: null,
    },
  };
}

export function noContentResponse(): NoContentResponse {
  return {};
}
