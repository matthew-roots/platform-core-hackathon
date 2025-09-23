import { ItemService } from "@/work-item/domain/services/item.service";
import { APIError, ErrCode } from "encore.dev/api";
import log from "encore.dev/log";
import { DomainError } from "@/work-item/domain/errors";

/**
 * Use case for deleting an item
 */
export class DeleteItemUseCase {
  constructor(private itemService: ItemService) { }

  /**
   * Execute the use case
   */
  async execute(id: string, organizationId: string): Promise<void> {
    log.info("DELETE USE CASE CALLED", { id, organizationId });
    try {
      await this.itemService.deleteItem(id, organizationId);
      log.info("DELETE USE CASE SUCCESS", { id });
    } catch (error) {
      // Log the original error for debugging
      log.error("DELETE USE CASE ERROR", error);

      // Check if it's already an APIError, if so preserve it
      if (error instanceof APIError) {
        throw error;
      }

      // Check if it's a domain error (like ItemNotFoundError), preserve those too
      if (error instanceof DomainError) {
        throw error;
      }

      // Convert generic errors to not found
      throw new APIError(ErrCode.NotFound, `Item with ID ${id} not found`);
    }
  }
}
