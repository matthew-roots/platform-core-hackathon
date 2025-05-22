import { EventsService, EventType } from "../../../domain/ports/services/events.service";

/**
 * Helper function to process BigInt values in objects
 * Converts BigInt values to numbers or strings to make them serializable
 */
function processBigIntValues(obj: unknown): unknown {
  // Handle null or undefined
  if (obj === null || obj === undefined) {
    return obj;
  }
  
  // Handle BigInt values directly
  if (typeof obj === 'bigint') {
    return Number(obj); // Convert to number (may lose precision for very large values)
  }
  
  // Handle arrays
  if (Array.isArray(obj)) {
    return obj.map(processBigIntValues);
  }
  
  // Handle objects
  if (typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      result[key] = processBigIntValues(value);
    }
    return result;
  }
  
  // Return other primitive values as is
  return obj;
}

/**
 * Azure Event Hub implementation of the EventsService
 * This is a placeholder for future implementation of event-driven capabilities
 */
export class AzureEventHubAdapter implements EventsService {
  /**
   * Publish an event to Azure Event Hub
   * @param eventType The type of event
   * @param data The event payload
   */
  async publishEvent<T>(eventType: string, data: T): Promise<void> {
    // Process BigInt values to make the data serializable
    const processedData = processBigIntValues(data);
    
    // This is a placeholder for future implementation
    console.log(`Event published: ${eventType}`, processedData);
    // Will integrate with Azure Event Hub in the future
  }
  
  /**
   * Subscribe to events from Azure Event Hub
   * @param eventType The type of event to subscribe to
   * @param handler The handler function to process events
   */
  async subscribeToEvent<T>(eventType: string, handler: (data: T) => Promise<void>): Promise<void> {
    // This is a placeholder for future implementation
    console.log(`Subscribed to event: ${eventType}`);
    // Will integrate with Azure Event Hub in the future
  }
}