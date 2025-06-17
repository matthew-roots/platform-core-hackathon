import { SingleResponse, PaginatedListResponse } from "@/_shared/responses";
import { PER_PAGE } from "@/_shared/constants";

/**
 * Structured logging utility for consistent logging across the application
 */
export const logger = {
  info: (message: string, context?: Record<string, any>) => {
    console.log(JSON.stringify({
      level: 'info',
      message,
      timestamp: new Date().toISOString(),
      ...context
    }));
  },
  error: (message: string, error?: any, context?: Record<string, any>) => {
    console.error(JSON.stringify({
      level: 'error',
      message,
      error: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString(),
      ...context
    }));
  },
  debug: (message: string, context?: Record<string, any>) => {
    console.log(JSON.stringify({
      level: 'debug',
      message,
      timestamp: new Date().toISOString(),
      ...context
    }));
  }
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
