/**
 * Events service interface for event-driven architecture
 * Will be implemented with Azure Event Hub in the future
 */
export interface EventsService {
  /**
   * Publish an event to the event hub
   * @param eventType The type of event
   * @param data The event payload
   */
  publishEvent<T>(eventType: string, data: T): Promise<void>;

  /**
   * Subscribe to events of a specific type
   * @param eventType The type of event to subscribe to
   * @param handler The handler function to process events
   */
  subscribeToEvent<T>(
    eventType: string,
    handler: (data: T) => Promise<void>,
  ): Promise<void>;
}

/**
 * Common event types that will be used in the system
 */
export enum EventType {
  ITEM_CREATED = "item.created",
  ITEM_UPDATED = "item.updated",
  ITEM_DELETED = "item.deleted",
  ITEM_ASSIGNED = "item.assigned",
  ITEM_LOCKED = "item.locked",
  ITEM_STATUS_CHANGED = "item.status.changed",
  DOCUMENT_ADDED = "document.added",
  DOCUMENT_REMOVED = "document.removed",
  TAG_ADDED = "tag.added",
  TAG_REMOVED = "tag.removed",
}
