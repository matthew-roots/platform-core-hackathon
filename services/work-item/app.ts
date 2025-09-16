import { api } from "encore.dev/api";
import {
  HealthCheckStatus,
  HealthCheckResponse,
} from "@roots-ai/platform-types/health-check";

// Import controllers
import * as itemController from "./infrastructure/controllers/item.controller";
import * as tagController from "./infrastructure/controllers/tag.controller";
import * as itemDocumentsController from "./infrastructure/controllers/item-documents.controller";

// Export API endpoints - Item Management
export const createItem = itemController.createItem;
export const getItemById = itemController.getItemById;
export const getItemByAutomationId = itemController.getItemByAutomationId;
export const getItemsByProjectId = itemController.getItemsByProjectId;
export const updateItem = itemController.updateItem;
export const deleteItem = itemController.deleteItem;
export const getNextItem = itemController.getNextItem;
export const requeueItem = itemController.requeueItem;

// Export API endpoints - Tag Management
export const createTag = tagController.createTag;
export const listTags = tagController.listTags;
export const addTagToItem = tagController.addTagToItem;
export const removeTagFromItem = tagController.removeTagFromItem;
export const getTagsForItem = tagController.getTagsForItem;
export const getItemsByTag = tagController.getItemsByTag;

// Export API endpoints - Document and Field Management
export const getItemWithDocuments = itemDocumentsController.getItemWithDocuments;
export const getItemWithFields = itemDocumentsController.getItemWithFields;
export const getItemWithFieldsAndDocuments = itemDocumentsController.getItemWithFieldsAndDocuments;
export const getItemDocuments = itemDocumentsController.getItemDocuments;
export const getItemFields = itemDocumentsController.getItemFields;
export const getDocumentById = itemDocumentsController.getDocumentById;

// Service health check
export const healthCheck = api(
  { expose: true, method: "GET", path: "/work-item/health-check" },
  async (): Promise<HealthCheckResponse> => {
    return {
      status: HealthCheckStatus.healthy,
    };
  },
);
