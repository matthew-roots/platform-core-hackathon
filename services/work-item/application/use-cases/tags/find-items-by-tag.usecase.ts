import { TagRepository } from "@/work-item/domain/ports/repositories/tag.repository";

/**
 * Use case for finding items that have a specific tag
 */
export class FindItemsByTagUseCase {
  constructor(private tagRepository: TagRepository) { }

  /**
   * Find all items in a project that have a specific tag
   */
  async execute(
    tagValue: string,
    projectId: string,
    organizationId: string,
  ): Promise<string[]> {
    // Find items by tag using repository
    return this.tagRepository.findItemsByTag(
      tagValue,
      projectId,
      organizationId,
    );
  }
}
