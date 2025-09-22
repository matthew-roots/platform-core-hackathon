import { ItemService } from "@/work-item/domain/services/item.service";
import { UpdateItemInput, Item } from "@/work-item/domain/entities/item.entity";
import { APIError, ErrCode } from "encore.dev/api";

/**
 * Use case for updating an existing item
 */
export class UpdateItemUseCase {
  constructor(private itemService: ItemService) { }

  /**
   * Execute the use case
   */
  async execute(
    id: string,
    organizationId: string,
    input: UpdateItemInput,
  ): Promise<Item> {
    const updatedItem = await this.itemService.updateItem(
      id,
      organizationId,
      input,
    );
    if (!updatedItem) {
      throw new APIError(ErrCode.NotFound, `Item with ID ${id} not found`);
    }

    return updatedItem;
  }
}
