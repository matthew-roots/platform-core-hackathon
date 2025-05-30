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

export interface NoContentResponse {
  /** No content response for successful delete operations */
}
