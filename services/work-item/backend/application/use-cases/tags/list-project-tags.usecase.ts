import { TagRepository } from "@/services/work-item/backend/domain/ports/repositories/tag.repository";
import { ProjectTagSummary } from "@/services/work-item/backend/domain/services/tag.service";

/**
 * Use case for listing all tags used in a project with usage statistics
 */
export class ListProjectTagsUseCase {
  constructor(private tagRepository: TagRepository) {}

  /**
   * Get all tags for a project with usage counts
   */
  async execute(
    projectId: string,
    tenantId: string,
  ): Promise<ProjectTagSummary[]> {
    // Get project tags using repository
    return this.tagRepository.getProjectTags(projectId, tenantId);
  }
}
