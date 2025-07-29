/**
 * Dependency injection configuration for the work item service
 * This provides a simple factory pattern for creating dependencies
 */

import { getCosmosConfig } from "./cosmos.config";

// Repositories
import { ItemRepository } from "@/services/work-item/backend/domain/ports/repositories/item.repository";
import { TagRepository } from "@/services/work-item/backend/domain/ports/repositories/tag.repository";
import { CosmosItemRepository } from "@/services/work-item/backend/infrastructure/adapters/repositories/cosmos-item.repository";
import { CosmosTagRepository } from "@/services/work-item/backend/infrastructure/adapters/repositories/cosmos-tag.repository";

// Services
import { ItemService } from "@/services/work-item/backend/domain/services/item.service";

// Use Cases - Items
import { CreateItemUseCase } from "@/services/work-item/backend/application/use-cases/items/create-item.usecase";
import { GetItemUseCase } from "@/services/work-item/backend/application/use-cases/items/get-item.usecase";
import { UpdateItemUseCase } from "@/services/work-item/backend/application/use-cases/items/update-item.usecase";
import { DeleteItemUseCase } from "@/services/work-item/backend/application/use-cases/items/delete-item.usecase";
import { ListItemsUseCase } from "@/services/work-item/backend/application/use-cases/items/list-items.usecase";
import { GetNextItemUseCase } from "@/services/work-item/backend/application/use-cases/items/get-next-item.usecase";
import { RequeueItemUseCase } from "@/services/work-item/backend/application/use-cases/items/requeue-item.usecase";

// Use Cases - Tags
import { AddTagToItemUseCase } from "@/services/work-item/backend/application/use-cases/tags/add-tag-to-item.usecase";
import { RemoveTagsFromItemUseCase } from "@/services/work-item/backend/application/use-cases/tags/remove-tags-from-item.usecase";
import { GetTagsForItemUseCase } from "@/services/work-item/backend/application/use-cases/tags/get-tags-for-item.usecase";
import { ListProjectTagsUseCase } from "@/services/work-item/backend/application/use-cases/tags/list-project-tags.usecase";
import { FindItemsByTagUseCase } from "@/services/work-item/backend/application/use-cases/tags/find-items-by-tag.usecase";

/**
 * Dependency container interface
 */
export interface DependencyContainer {
  // Repositories
  itemRepository: ItemRepository;
  tagRepository: TagRepository;

  // Domain Services
  itemService: ItemService;

  // Use Cases - Items
  createItemUseCase: CreateItemUseCase;
  getItemUseCase: GetItemUseCase;
  updateItemUseCase: UpdateItemUseCase;
  deleteItemUseCase: DeleteItemUseCase;
  listItemsUseCase: ListItemsUseCase;
  getNextItemUseCase: GetNextItemUseCase;
  requeueItemUseCase: RequeueItemUseCase;

  // Use Cases - Tags
  addTagToItemUseCase: AddTagToItemUseCase;
  removeTagsFromItemUseCase: RemoveTagsFromItemUseCase;
  getTagsForItemUseCase: GetTagsForItemUseCase;
  listProjectTagsUseCase: ListProjectTagsUseCase;
  findItemsByTagUseCase: FindItemsByTagUseCase;
}

/**
 * Creates and configures all dependencies
 * This is a simple factory pattern that could be replaced with a more sophisticated DI container
 */
export function createDependencyContainer(): DependencyContainer {
  // Get Cosmos configuration
  const { client, databaseId } = getCosmosConfig();

  // Create repositories
  const itemRepository = new CosmosItemRepository(client, databaseId);
  const tagRepository = new CosmosTagRepository(client, databaseId);

  // Create domain services
  const itemService = new ItemService(itemRepository);

  // Create use cases - Items
  const createItemUseCase = new CreateItemUseCase(itemService);
  const getItemUseCase = new GetItemUseCase(itemService);
  const updateItemUseCase = new UpdateItemUseCase(itemService);
  const deleteItemUseCase = new DeleteItemUseCase(itemService);
  const listItemsUseCase = new ListItemsUseCase(itemService);
  const getNextItemUseCase = new GetNextItemUseCase(itemService);
  const requeueItemUseCase = new RequeueItemUseCase(itemService);

  // Create use cases - Tags
  const addTagToItemUseCase = new AddTagToItemUseCase(
    tagRepository,
    itemRepository,
  );
  const removeTagsFromItemUseCase = new RemoveTagsFromItemUseCase(
    tagRepository,
    itemRepository,
  );
  const getTagsForItemUseCase = new GetTagsForItemUseCase(
    tagRepository,
    itemRepository,
  );
  const listProjectTagsUseCase = new ListProjectTagsUseCase(tagRepository);
  const findItemsByTagUseCase = new FindItemsByTagUseCase(tagRepository);

  return {
    // Repositories
    itemRepository,
    tagRepository,

    // Domain Services
    itemService,

    // Use Cases - Items
    createItemUseCase,
    getItemUseCase,
    updateItemUseCase,
    deleteItemUseCase,
    listItemsUseCase,
    getNextItemUseCase,
    requeueItemUseCase,

    // Use Cases - Tags
    addTagToItemUseCase,
    removeTagsFromItemUseCase,
    getTagsForItemUseCase,
    listProjectTagsUseCase,
    findItemsByTagUseCase,
  };
}

// Create a singleton instance
let containerInstance: DependencyContainer | null = null;

/**
 * Gets the dependency container singleton
 */
export function getDependencyContainer(): DependencyContainer {
  if (!containerInstance) {
    containerInstance = createDependencyContainer();
  }
  return containerInstance;
}
