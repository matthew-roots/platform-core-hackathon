import { api } from "encore.dev/api";
import { authHandler } from "encore.dev/auth";
import { AuthParams, AuthData } from "./infrastructure/auth/bearer-auth";

// Import controllers
import * as itemController from "./infrastructure/controllers/item.controller";
import * as documentController from "./infrastructure/controllers/document.controller";
import * as tagController from "./infrastructure/controllers/tag.controller";



// Export API endpoints
export const createItem = itemController.createItem;
export const getItemById = itemController.getItemById;
export const getItemByDisplayId = itemController.getItemByDisplayId;
export const listItems = itemController.listItems;
export const listItemsByProject = itemController.listItemsByProject;
export const updateItem = itemController.updateItem;
export const deleteItem = itemController.deleteItem;
export const getAllItems = itemController.getAllItems;

// Document endpoints (placeholders)
export const uploadDocument = documentController.uploadDocument;
export const getDocuments = documentController.getDocuments;
export const deleteDocument = documentController.deleteDocument;

// Tag endpoints (placeholders)
export const createTag = tagController.createTag;
export const listTags = tagController.listTags;


// Service health check
export const healthCheck = api(
  { expose: true, method: "GET", path: "/" },
  async (): Promise<{ status: string, version: string }> => {
    return { 
      status: "healthy", 
      version: "1.0.0"
    };
  }
);