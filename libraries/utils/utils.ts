import { APIError } from "encore.dev/api";
import { OmitMetadata } from "@roots-ai/platform-types/base-models";
import {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@roots-ai/platform-types/responses";
import { PER_PAGE } from "../constants/constants";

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
