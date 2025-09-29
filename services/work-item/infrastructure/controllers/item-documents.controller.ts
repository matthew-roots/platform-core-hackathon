import log from "encore.dev/log";
import { api, APIError, ErrCode } from "encore.dev/api";
import { Query } from "encore.dev/api";
import { SingleResponse } from "@roots-ai/platform-types/responses";
import { singleResponse } from "@roots-ai/platform-libraries/utils/utils";
import {
  getAuthDataOrThrow,
  checkOrganizationAccess,
  checkProjectAccess,
} from "@/auth/utils/check-access";
import {
  ItemWithDocumentsDto,
  DocumentsListResponseDto,
  FieldsListResponseDto,
} from "@/work-item/application/dtos/item-with-documents.dto";
import { ItemResponseMapper } from "@/work-item/infrastructure/mappers/item-response.mapper";
import { getDependencyContainer } from "@/work-item/infrastructure/config/dependencies";

// Get dependencies from the container
const container = getDependencyContainer();
const { getItemUseCase } = container;

// Request parameter interfaces for Encore validation
export interface GetItemWithDocumentsParams {
  id: string;
  projectId: string;
  includeFields?: Query<boolean>;
}

export interface GetItemDocumentsParams {
  id: string;
  projectId: string;
  type?: Query<string>;
  status?: Query<string>;
  includeFields?: Query<boolean>;
}

export interface GetItemFieldsParams {
  id: string;
  projectId: string;
  documentId?: Query<string>;
  key?: Query<string>;
  type?: Query<string>;
}

/**
 * Get item by ID with documents and optionally fields
 */
export const getItemWithDocuments = api<
  GetItemWithDocumentsParams,
  SingleResponse<ItemWithDocumentsDto>
>(
  { method: "GET", path: "/items/:id/full", expose: true },
  async ({
    id,
    projectId,
    includeFields = false,
  }: GetItemWithDocumentsParams): Promise<SingleResponse<ItemWithDocumentsDto>> => {
    let auth;
    try {
      auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(projectId);
      
      log.debug("Getting item with documents", {
        itemId: id,
        organizationId: auth.organizationId,
        includeFields,
      });

      // Use the repository to get the item with full data (includes documents and reviews)
      const item = await getItemUseCase.executeByIdWithFullData(
        id,
        auth.organizationId,
      );

      if (!item) {
        throw new APIError(ErrCode.NotFound, `Item with ID ${id} not found`);
      }

      // Convert to response DTO using the mapper
      const itemResponse = ItemResponseMapper.toResponseDto(item);

      // Create the enhanced response with documents
      const response: ItemWithDocumentsDto = {
        ...itemResponse,
        documents: itemResponse.documents || [],
      };

      return singleResponse<ItemWithDocumentsDto>({ data: response });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to get item with documents", {
        error: err,
        itemId: id,
        organizationId: auth?.organizationId,
      });
      throw new APIError(ErrCode.Internal, "Failed to get item with documents");
    }
  },
);

/**
 * Get documents for a specific item
 */
export const getItemDocuments = api<
  GetItemDocumentsParams,
  SingleResponse<DocumentsListResponseDto>
>(
  { method: "GET", path: "/items/:id/documents", expose: true },
  async ({
    id,
    projectId,
    type,
    status,
    includeFields = false,
  }: GetItemDocumentsParams): Promise<SingleResponse<DocumentsListResponseDto>> => {
    let auth;
    try {
      auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(projectId);
      
      log.debug("Getting item documents", {
        itemId: id,
        organizationId: auth.organizationId,
        type,
        status,
        includeFields,
      });

      // Get the item with full data to access documents
      const item = await getItemUseCase.executeByIdWithFullData(
        id,
        auth.organizationId,
      );

      if (!item) {
        throw new APIError(ErrCode.NotFound, `Item with ID ${id} not found`);
      }

      // Filter documents based on query parameters
      let filteredDocuments = item.documents || [];

      if (type) {
        filteredDocuments = filteredDocuments.filter(doc => doc.type === type);
      }

      if (status) {
        filteredDocuments = filteredDocuments.filter(doc => doc.status === status);
      }

      // Convert to response DTOs using the mapper
      const itemResponse = ItemResponseMapper.toResponseDto(item);
      const documentDtos = filteredDocuments.map(doc => {
        // Find the corresponding DTO from the mapped response
        return itemResponse.documents?.find(d => d.id === doc.id);
      }).filter((dto): dto is NonNullable<typeof dto> => dto !== undefined);

      return singleResponse<DocumentsListResponseDto>({
        data: {
          documents: documentDtos,
          total: documentDtos.length,
        },
      });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to get item documents", {
        error: err,
        itemId: id,
        organizationId: auth?.organizationId,
      });
      throw new APIError(ErrCode.Internal, "Failed to get item documents");
    }
  },
);

/**
 * Get fields for a specific item
 */
export const getItemFields = api<
  GetItemFieldsParams,
  SingleResponse<FieldsListResponseDto>
>(
  { method: "GET", path: "/items/:id/fields", expose: true },
  async ({
    id,
    projectId,
    documentId,
    key,
    type,
  }: GetItemFieldsParams): Promise<SingleResponse<FieldsListResponseDto>> => {
    let auth;
    try {
      auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(projectId);
      
      log.debug("Getting item fields", {
        itemId: id,
        organizationId: auth.organizationId,
        documentId,
        key,
        type,
      });

      // Get the item with full data to access documents and fields
      const item = await getItemUseCase.executeByIdWithFullData(
        id,
        auth.organizationId,
      );

      if (!item) {
        throw new APIError(ErrCode.NotFound, `Item with ID ${id} not found`);
      }

      // Collect all fields from all documents
      let allFields: any[] = [];
      
      for (const document of item.documents || []) {
        if (document.fields) {
          allFields = allFields.concat(document.fields);
        }
      }

      // Apply filters
      if (documentId) {
        allFields = allFields.filter(field => field.documentId === documentId);
      }

      if (key) {
        allFields = allFields.filter(field => field.key === key);
      }

      if (type) {
        allFields = allFields.filter(field => field.type === type);
      }

      // Convert to response DTOs using the mapper
      const itemResponse = ItemResponseMapper.toResponseDto(item);
      const fieldDtos: any[] = [];

      // Collect field DTOs from all documents
      for (const documentDto of itemResponse.documents || []) {
        if (documentDto.fields) {
          fieldDtos.push(...documentDto.fields);
        }
      }

      // Apply the same filters to DTOs
      let filteredFieldDtos = fieldDtos;

      if (documentId) {
        filteredFieldDtos = filteredFieldDtos.filter(field => field.documentId === documentId);
      }

      if (key) {
        filteredFieldDtos = filteredFieldDtos.filter(field => field.key === key);
      }

      if (type) {
        filteredFieldDtos = filteredFieldDtos.filter(field => field.type === type);
      }

      return singleResponse<FieldsListResponseDto>({
        data: {
          fields: filteredFieldDtos,
          total: filteredFieldDtos.length,
        },
      });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to get item fields", {
        error: err,
        itemId: id,
        organizationId: auth?.organizationId,
      });
      throw new APIError(ErrCode.Internal, "Failed to get item fields");
    }
  },
);