import log from "encore.dev/log";
import { api, APIError, ErrCode } from "encore.dev/api";
import { Query } from "encore.dev/api";
import { prisma } from "@/db/connection";
import { IsUUID } from "@/types/validations";
import {
  SingleResponse,
  PaginatedListResponse,
} from "@roots-ai/platform-types/responses";
import {
  singleResponse,
  paginatedResponse,
} from "@roots-ai/platform-libraries/utils/utils";
import {
  getAuthDataOrThrow,
  checkOrganizationAccess,
  checkProjectAccess,
} from "@/auth/utils/check-access";
import {
  ItemWithDocumentsDto,
  ItemWithFieldsDto,
  ItemWithFieldsAndDocumentsDto,
  DocumentDto,
  FieldDto,
  GetItemWithDocumentsParams,
  GetItemDocumentsParams,
  GetItemFieldsParams,
  DocumentsListResponseDto,
  FieldsListResponseDto,
} from "@/work-item/application/dtos/item-with-documents.dto";

/**
 * Get item by ID with documents and fields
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

      // Fetch item with documents and optionally fields
      const item = await prisma.item.findUnique({
        where: { 
          id,
          organizationId: auth.organizationId,
        },
        include: {
          documents: includeFields ? {
            include: {
              fields: true,
            },
          } : true,
        },
      });

      if (!item) {
        throw new APIError(ErrCode.NotFound, `Item with ID ${id} not found`);
      }

      // Map to DTO structure
      const response: ItemWithDocumentsDto = {
        id: item.id,
        organizationId: item.organizationId,
        displayId: undefined, // These fields need to be mapped from actual item structure
        projectId: item.flowExecutionId, // Using flowExecutionId as proxy for projectId
        automationId: item.externalId || "",
        clientId: item.externalId || "",
        data: item.data as Record<string, any>,
        assignedTo: "",
        assignedBy: "",
        locked: false,
        lockedBy: "",
        priority: 0,
        lastUpdatedBy: "",
        statusId: item.status === "completed" ? 3 : item.status === "processing" ? 2 : 1,
        attempts: 0,
        nextReviewDate: null,
        deletedAt: null,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        documents: item.documents?.map(doc => ({
          id: doc.id,
          itemId: doc.itemId,
          organizationId: doc.organizationId,
          type: doc.type,
          name: doc.name,
          mimeType: doc.mimeType,
          size: doc.size ? Number(doc.size) : undefined,
          storageUri: doc.storageUri,
          content: doc.content,
          status: doc.status,
          pageCount: doc.pageCount,
          language: doc.language,
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
          processedAt: doc.processedAt,
          fields: includeFields && 'fields' in doc ? doc.fields?.map(field => ({
            id: field.id,
            documentId: field.documentId,
            itemId: field.itemId,
            key: field.key,
            type: field.type,
            value: field.value,
            confidence: field.confidence,
            boundingBox: field.boundingBox,
            pageNumber: field.pageNumber,
            isValid: field.isValid,
            validationError: field.validationError,
            createdAt: field.createdAt,
            updatedAt: field.updatedAt,
            extractedAt: field.extractedAt,
            validatedAt: field.validatedAt,
          })) : undefined,
        })),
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
      });

      // Build where clause
      const where: any = {
        itemId: id,
        organizationId: auth.organizationId,
      };
      
      if (type) where.type = type;
      if (status) where.status = status;

      // Fetch documents
      const documents = await prisma.document.findMany({
        where,
        include: includeFields ? {
          fields: true,
        } : undefined,
        orderBy: { createdAt: 'desc' },
      });

      const total = await prisma.document.count({ where });

      // Map to DTO structure
      const documentDtos: DocumentDto[] = documents.map(doc => ({
        id: doc.id,
        itemId: doc.itemId,
        organizationId: doc.organizationId,
        type: doc.type,
        name: doc.name,
        mimeType: doc.mimeType,
        size: doc.size,
        storageUri: doc.storageUri,
        content: doc.content,
        status: doc.status,
        pageCount: doc.pageCount,
        language: doc.language,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
        processedAt: doc.processedAt,
        fields: includeFields && 'fields' in doc ? doc.fields?.map(field => ({
          id: field.id,
          documentId: field.documentId,
          itemId: field.itemId,
          key: field.key,
          type: field.type,
          value: field.value,
          confidence: field.confidence,
          boundingBox: field.boundingBox,
          pageNumber: field.pageNumber,
          isValid: field.isValid,
          validationError: field.validationError,
          createdAt: field.createdAt,
          updatedAt: field.updatedAt,
          extractedAt: field.extractedAt,
          validatedAt: field.validatedAt,
        })) : undefined,
      }));

      return singleResponse<DocumentsListResponseDto>({
        data: {
          documents: documentDtos,
          total,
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

      // Build where clause
      const where: any = {
        itemId: id,
        organizationId: auth.organizationId,
      };
      
      if (documentId) where.documentId = documentId;
      if (key) where.key = key;
      if (type) where.type = type;

      // Fetch fields
      const fields = await prisma.field.findMany({
        where,
        orderBy: [
          { documentId: 'asc' },
          { key: 'asc' },
        ],
      });

      const total = await prisma.field.count({ where });

      // Map to DTO structure
      const fieldDtos: FieldDto[] = fields.map(field => ({
        id: field.id,
        documentId: field.documentId,
        itemId: field.itemId,
        key: field.key,
        type: field.type,
        value: field.value,
        confidence: field.confidence,
        boundingBox: field.boundingBox,
        pageNumber: field.pageNumber,
        isValid: field.isValid,
        validationError: field.validationError,
        createdAt: field.createdAt,
        updatedAt: field.updatedAt,
        extractedAt: field.extractedAt,
        validatedAt: field.validatedAt,
      }));

      return singleResponse<FieldsListResponseDto>({
        data: {
          fields: fieldDtos,
          total,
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

/**
 * Get a specific document by ID
 */
export const getDocumentById = api<
  { id: string & IsUUID; itemId: string & IsUUID; projectId: string & IsUUID; includeFields?: Query<boolean> },
  SingleResponse<DocumentDto>
>(
  { method: "GET", path: "/items/:itemId/documents/:id", expose: true },
  async ({
    id,
    itemId,
    projectId,
    includeFields = false,
  }): Promise<SingleResponse<DocumentDto>> => {
    let auth;
    try {
      auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(projectId);
      
      log.debug("Getting document by ID", {
        documentId: id,
        itemId,
        organizationId: auth.organizationId,
      });

      // Fetch document
      const document = await prisma.document.findUnique({
        where: {
          id,
          itemId,
          organizationId: auth.organizationId,
        },
        include: includeFields ? {
          fields: true,
        } : undefined,
      });

      if (!document) {
        throw new APIError(ErrCode.NotFound, `Document with ID ${id} not found`);
      }

      // Map to DTO structure
      const documentDto: DocumentDto = {
        id: document.id,
        itemId: document.itemId,
        organizationId: document.organizationId,
        type: document.type,
        name: document.name,
        mimeType: document.mimeType,
        size: document.size ? Number(document.size) : undefined,
        storageUri: document.storageUri,
        content: document.content,
        status: document.status,
        pageCount: document.pageCount,
        language: document.language,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
        processedAt: document.processedAt,
        fields: includeFields && 'fields' in document ? document.fields?.map(field => ({
          id: field.id,
          documentId: field.documentId,
          itemId: field.itemId,
          key: field.key,
          type: field.type,
          value: field.value,
          confidence: field.confidence,
          boundingBox: field.boundingBox,
          pageNumber: field.pageNumber,
          isValid: field.isValid,
          validationError: field.validationError,
          createdAt: field.createdAt,
          updatedAt: field.updatedAt,
          extractedAt: field.extractedAt,
          validatedAt: field.validatedAt,
        })) : undefined,
      };

      return singleResponse<DocumentDto>({ data: documentDto });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to get document", {
        error: err,
        documentId: id,
        organizationId: auth?.organizationId,
      });
      throw new APIError(ErrCode.Internal, "Failed to get document");
    }
  },
);

/**
 * Get item by ID with all fields (from all documents)
 */
export const getItemWithFields = api<
  GetItemWithDocumentsParams,
  SingleResponse<ItemWithFieldsDto>
>(
  { method: "GET", path: "/items/:id/with-fields", expose: true },
  async ({
    id,
    projectId,
  }: GetItemWithDocumentsParams): Promise<SingleResponse<ItemWithFieldsDto>> => {
    let auth;
    try {
      auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(projectId);
      
      log.debug("Getting item with fields", {
        itemId: id,
        organizationId: auth.organizationId,
      });

      // Fetch item
      const item = await prisma.item.findUnique({
        where: { 
          id,
          organizationId: auth.organizationId,
        },
      });

      if (!item) {
        throw new APIError(ErrCode.NotFound, `Item with ID ${id} not found`);
      }

      // Fetch all fields for this item
      const fields = await prisma.field.findMany({
        where: {
          itemId: id,
          organizationId: auth.organizationId,
        },
        orderBy: [
          { documentId: 'asc' },
          { key: 'asc' },
        ],
      });

      // Map to DTO structure
      const response: ItemWithFieldsDto = {
        id: item.id,
        organizationId: item.organizationId,
        displayId: undefined,
        projectId: item.flowExecutionId,
        automationId: item.externalId || "",
        clientId: item.externalId || "",
        data: item.data as Record<string, any>,
        assignedTo: "",
        assignedBy: "",
        locked: false,
        lockedBy: "",
        priority: 0,
        lastUpdatedBy: "",
        statusId: item.status === "completed" ? 3 : item.status === "processing" ? 2 : 1,
        attempts: 0,
        nextReviewDate: null,
        deletedAt: null,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        fields: fields.map(field => ({
          id: field.id,
          documentId: field.documentId,
          itemId: field.itemId,
          key: field.key,
          type: field.type,
          value: field.value,
          confidence: field.confidence,
          boundingBox: field.boundingBox,
          pageNumber: field.pageNumber,
          isValid: field.isValid,
          validationError: field.validationError,
          createdAt: field.createdAt,
          updatedAt: field.updatedAt,
          extractedAt: field.extractedAt,
          validatedAt: field.validatedAt,
        })),
      };

      return singleResponse<ItemWithFieldsDto>({ data: response });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to get item with fields", {
        error: err,
        itemId: id,
        organizationId: auth?.organizationId,
      });
      throw new APIError(ErrCode.Internal, "Failed to get item with fields");
    }
  },
);

/**
 * Get item by ID with both documents and all fields
 */
export const getItemWithFieldsAndDocuments = api<
  GetItemWithDocumentsParams,
  SingleResponse<ItemWithFieldsAndDocumentsDto>
>(
  { method: "GET", path: "/items/:id/with-fields-and-documents", expose: true },
  async ({
    id,
    projectId,
  }: GetItemWithDocumentsParams): Promise<SingleResponse<ItemWithFieldsAndDocumentsDto>> => {
    let auth;
    try {
      auth = getAuthDataOrThrow();
      checkOrganizationAccess(auth.organizationId);
      checkProjectAccess(projectId);
      
      log.debug("Getting item with fields and documents", {
        itemId: id,
        organizationId: auth.organizationId,
      });

      // Fetch item with documents
      const item = await prisma.item.findUnique({
        where: { 
          id,
          organizationId: auth.organizationId,
        },
        include: {
          documents: true,
        },
      });

      if (!item) {
        throw new APIError(ErrCode.NotFound, `Item with ID ${id} not found`);
      }

      // Fetch all fields for this item
      const fields = await prisma.field.findMany({
        where: {
          itemId: id,
          organizationId: auth.organizationId,
        },
        orderBy: [
          { documentId: 'asc' },
          { key: 'asc' },
        ],
      });

      // Map to DTO structure
      const response: ItemWithFieldsAndDocumentsDto = {
        id: item.id,
        organizationId: item.organizationId,
        displayId: undefined,
        projectId: item.flowExecutionId,
        automationId: item.externalId || "",
        clientId: item.externalId || "",
        data: item.data as Record<string, any>,
        assignedTo: "",
        assignedBy: "",
        locked: false,
        lockedBy: "",
        priority: 0,
        lastUpdatedBy: "",
        statusId: item.status === "completed" ? 3 : item.status === "processing" ? 2 : 1,
        attempts: 0,
        nextReviewDate: null,
        deletedAt: null,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        fields: fields.map(field => ({
          id: field.id,
          documentId: field.documentId,
          itemId: field.itemId,
          key: field.key,
          type: field.type,
          value: field.value,
          confidence: field.confidence,
          boundingBox: field.boundingBox,
          pageNumber: field.pageNumber,
          isValid: field.isValid,
          validationError: field.validationError,
          createdAt: field.createdAt,
          updatedAt: field.updatedAt,
          extractedAt: field.extractedAt,
          validatedAt: field.validatedAt,
        })),
        documents: item.documents?.map(doc => ({
          id: doc.id,
          itemId: doc.itemId,
          organizationId: doc.organizationId,
          type: doc.type,
          name: doc.name,
          mimeType: doc.mimeType,
          size: doc.size ? Number(doc.size) : undefined,
          storageUri: doc.storageUri,
          content: doc.content,
          status: doc.status,
          pageCount: doc.pageCount,
          language: doc.language,
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
          processedAt: doc.processedAt,
        })),
      };

      return singleResponse<ItemWithFieldsAndDocumentsDto>({ data: response });
    } catch (err) {
      if (err instanceof APIError) {
        throw err;
      }
      log.error("Failed to get item with fields and documents", {
        error: err,
        itemId: id,
        organizationId: auth?.organizationId,
      });
      throw new APIError(ErrCode.Internal, "Failed to get item with fields and documents");
    }
  },
);