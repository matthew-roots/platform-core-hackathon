import { Item } from "@/work-item/domain/entities/item.entity";
import {
  ItemResponseDto,
  UserDto,
  DocumentDto,
  FieldDto,
  ItemReviewDto,
  FieldExtractionDto,
} from "@/work-item/application/dtos/item.dto";

/**
 * Response mappers for converting domain entities to DTOs
 */
export class ItemResponseMapper {
  /**
   * Map Item domain entity to ItemResponseDto
   */
  static toResponseDto(item: Item): ItemResponseDto {
    return {
      // Existing fields
      id: item.id,
      organizationId: item.organizationId,
      displayId: item.displayId ?? 0,
      projectId: item.projectId,
      assignedTo: item.assignedTo,
      assignedBy: item.assignedBy,
      lastUpdatedBy: item.lastUpdatedBy,
      status: item.status,
      deletedAt: item.deletedAt,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,

      // New enhanced fields
      agentSummary: item.agentSummary,
      agentProcessingTime: item.agentProcessingTime,
      assignedToUser: this.mapUserDto(item.assignedToUser),
      documents: item.documents.map((doc) => this.mapDocumentDto(doc)),
      itemReviews: item.itemReviews.map((review) =>
        this.mapItemReviewDto(review),
      ),
    };
  }

  /**
   * Map embedded user to UserDto
   */
  private static mapUserDto(user: Item["assignedToUser"]): UserDto {
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
    };
  }

  /**
   * Map embedded document to DocumentDto
   */
  private static mapDocumentDto(document: Item["documents"][0]): DocumentDto {
    return {
      id: document.id,
      itemId: document.itemId,
      organizationId: document.organizationId,
      flowExecutionId: document.flowExecutionId,
      stepExecutionId: document.stepExecutionId || undefined,
      externalId: document.externalId || undefined,
      type: document.type,
      name: document.name,
      mimeType: document.mimeType || undefined,
      size: document.size ? Number(document.size) : undefined,
      storageUri: document.storageUri || undefined,
      content: document.content || undefined,
      status: document.status,
      pageCount: document.pageCount || undefined,
      language: document.language || undefined,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
      processedAt: document.processedAt || undefined,
      fields: document.fields.map((field) => this.mapFieldDto(field)),
    };
  }

  /**
   * Map embedded field to FieldDto
   */
  private static mapFieldDto(
    field: Item["documents"][0]["fields"][0],
  ): FieldDto {
    return {
      id: field.id,
      documentId: field.documentId,
      itemId: field.itemId,
      organizationId: field.organizationId,
      key: field.key,
      type: field.type,
      value: field.value,
      confidence: field.confidence || undefined,
      boundingBox: field.boundingBox || undefined,
      pageNumber: field.pageNumber || undefined,
      isValid: field.isValid,
      validationError: field.validationError || undefined,
      createdAt: field.createdAt,
      updatedAt: field.updatedAt,
      extractedAt: field.extractedAt || undefined,
      validatedAt: field.validatedAt || undefined,
    };
  }

  /**
   * Map embedded item review to ItemReviewDto
   */
  private static mapItemReviewDto(
    review: Item["itemReviews"][0],
  ): ItemReviewDto {
    return {
      id: review.id,
      itemOrganizationId: review.itemOrganizationId,
      itemId: review.itemId,
      fileId: review.fileId,
      flowExecutionId: review.flowExecutionId,
      temporalActivityId: review.temporalActivityId,
      itemNumber: review.itemNumber,
      status: review.status as any, // Cast to ReviewStatus enum
      agentName: review.agentName,
      agentVersion: review.agentVersion,
      totalFields: review.totalFields,
      completedFields: review.completedFields,
      requiredFields: review.requiredFields,
      fieldsNeedReview: review.fieldsNeedReview,
      completionPercentage: review.completionPercentage,
      assignedTo: review.assignedTo,
      createdAt: review.createdAt,
      submittedAt: review.submittedAt,
      completedAt: review.completedAt,
      fieldExtractions: review.fieldExtractions.map((extraction) =>
        this.mapFieldExtractionDto(extraction),
      ),
    };
  }

  /**
   * Map embedded field extraction to FieldExtractionDto
   */
  private static mapFieldExtractionDto(
    extraction: Item["itemReviews"][0]["fieldExtractions"][0],
  ): FieldExtractionDto {
    return {
      id: extraction.id,
      itemReviewId: extraction.itemReviewId,
      currentVersionId: extraction.currentVersionId,
      temporalActivityId: extraction.temporalActivityId,
      status: extraction.status as any, // Cast to FieldStatus enum
      requiresReview: extraction.requiresReview,
      createdAt: extraction.createdAt,
      lastUpdated: extraction.lastUpdated,
    };
  }

  /**
   * Map array of Item domain entities to array of ItemResponseDto
   */
  static toResponseDtoArray(items: Item[]): ItemResponseDto[] {
    return items.map((item) => this.toResponseDto(item));
  }
}
