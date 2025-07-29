export interface SingleResponse<T> {
  /** The item */
  data: T;
}

export interface PaginatedListResponse<T> {
  /** The list of items */
  data: T[];

  meta: {
    /** The total number of items */
    total: number;

    /** The number of items per page */
    perPage: number;

    /** The current page number */
    page: number;
  };
  links: {
    /** The URL of the next page */
    next?: string;

    /** The URL of the previous page */
    prev?: string;
  };
}

export interface ErrorResponse {
  /** The error message */
  message: string;
}

// OpenAPI-compliant response formatters
export interface ApiSingleResponse<T> {
  data: T;
}

export interface ApiListResponse<T> {
  data: T[];
  meta: {
    total: number;
    perPage: number;
    page: number;
  };
  links: {
    next?: string;
    prev?: string;
  };
}

/**
 * Format a single item response for OpenAPI compliance
 */
export function formatSingleResponse<T>(data: T): ApiSingleResponse<T> {
  return { data };
}

/**
 * Format a paginated list response for OpenAPI compliance
 */
export function formatListResponse<T>(
  items: T[],
  total: number,
  page: number,
  perPage: number,
  baseUrl?: string,
  path?: string
): ApiListResponse<T> {
  const hasNext = page * perPage < total;
  const hasPrev = page > 1;

  const links: { next?: string; prev?: string } = {};

  if (baseUrl && path) {
    if (hasNext) {
      links.next = `${baseUrl}${path}?page=${page + 1}&limit=${perPage}`;
    }
    if (hasPrev) {
      links.prev = `${baseUrl}${path}?page=${page - 1}&limit=${perPage}`;
    }
  }

  return {
    data: items,
    meta: {
      total,
      perPage,
      page,
    },
    links,
  };
}
export interface NoContentResponse {
  /** No content response for successful delete operations */
}
