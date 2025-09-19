import { TagRepository } from "@/work-item/domain/ports/repositories/tag.repository";
import { ProjectTagSummary } from "@/work-item/domain/services/tag.service";

/**
 * Use case for listing all tags used in a project with usage statistics
 */
export class ListProjectTagsUseCase {
  constructor(private tagRepository: TagRepository) { }

  /**
   * Get all tags for a project with usage counts
   */
  async execute(
    projectId: string,
    organizationId: string,
  ): Promise<ProjectTagSummary[]> {
    // Get project tags using repository
    return this.tagRepository.getProjectTags(projectId, organizationId);
  }
}
