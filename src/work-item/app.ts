import { api } from "encore.dev/api";


// Import controllers
import * as itemController from "./infrastructure/controllers/item.controller";

// Export API endpoints
export const createItem = itemController.createItem;
export const getItemById = itemController.getItemById;
export const getItemByDisplayId = itemController.getItemByDisplayId;
export const updateItem = itemController.updateItem;
export const deleteItem = itemController.deleteItem;
export const getNextItem = itemController.getNextItem;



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