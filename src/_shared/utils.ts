import { APIError } from "encore.dev/api";
import { getAuthData } from "~encore/auth";
import {
  SingleResponse,
  PaginatedListResponse,
  NoContentResponse,
} from "@/_shared/responses";
import { PER_PAGE } from "@/_shared/constants";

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

export function singleResponse<T>({ data }: { data: T }): SingleResponse<T> {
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
