# Tag Controller Documentation

The Tag Controller provides comprehensive functionality for managing tags on work items in the Encore.ts platform. Tags are stored as embedded arrays within item documents in Cosmos DB for optimal performance.

## Features

- ✅ Create tags for items
- ✅ Get all tags for a specific item  
- ✅ Get aggregated tags for a project with usage statistics
- ✅ Add tags to items
- ✅ Remove tags from items (single or multiple)
- ✅ Find items by tag value
- ✅ Tag validation and sanitization
- ✅ Duplicate prevention

## Tag Structure

Tags are embedded within item documents with the following structure:

```typescript
interface EmbeddedTag {
  id: string;           // Unique identifier for the tag
  value: string;        // Tag name (normalized to lowercase)
  createdAt: string;    // ISO timestamp when tag was created
  updatedAt: string;    // ISO timestamp when tag was last updated
}
```

## API Endpoints

### 1. Create Tag for Item

Creates a new tag and adds it to a specific item.

**Endpoint:** `POST /tags`
**Auth:** Required

```bash
curl -X POST "http://127.0.0.1:4000/tags" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "name": "urgent",
    "itemId": "123e4567-e89b-12d3-a456-426614174000"
  }'
```

**Response:**
```json
{
  "data": {
    "id": "tag-uuid",
    "value": "urgent",
    "createdAt": "2025-06-04T18:37:35.000Z",
    "updatedAt": "2025-06-04T18:37:35.000Z"
  }
}
```

### 2. List Project Tags

Gets all tags used in a project with usage statistics, sorted by frequency.

**Endpoint:** `GET /projects/:projectId/tags`
**Auth:** Required

```bash
curl "http://127.0.0.1:4000/projects/123e4567-e89b-12d3-a456-426614174000/tags?page=1&limit=20" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response:**
```json
{
  "data": [
    {
      "tag": "urgent",
      "count": 15,
      "lastUsed": "2025-06-04T18:37:35.000Z"
    },
    {
      "tag": "review-needed",
      "count": 8,
      "lastUsed": "2025-06-04T17:20:10.000Z"
    }
  ],
  "meta": {
    "total": 25,
    "perPage": 20,
    "page": 1
  },
  "links": {
    "next": "/projects/123e4567-e89b-12d3-a456-426614174000/tags?page=2&limit=20"
  }
}
```

### 3. Add Tag to Item

Adds a tag to an existing item (creates tag if it doesn't exist on the item).

**Endpoint:** `POST /items/:itemId/tags`
**Auth:** Required

```bash
curl -X POST "http://127.0.0.1:4000/items/123e4567-e89b-12d3-a456-426614174000/tags" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "tagName": "high-priority"
  }'
```

**Response:**
```json
{
  "data": [
    {
      "id": "existing-tag-1",
      "value": "urgent",
      "createdAt": "2025-06-04T18:37:35.000Z",
      "updatedAt": "2025-06-04T18:37:35.000Z"
    },
    {
      "id": "new-tag-id",
      "value": "high-priority",
      "createdAt": "2025-06-04T18:45:22.000Z",
      "updatedAt": "2025-06-04T18:45:22.000Z"
    }
  ]
}
```

### 4. Remove Tags from Item

Removes one or more tags from an item by tag IDs.

**Endpoint:** `DELETE /items/:itemId/tags`
**Auth:** Required

```bash
curl -X DELETE "http://127.0.0.1:4000/items/123e4567-e89b-12d3-a456-426614174000/tags" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "tagIds": ["tag-id-1", "tag-id-2"]
  }'
```

**Response:**
```json
{
  "data": [
    {
      "id": "remaining-tag-id",
      "value": "urgent",
      "createdAt": "2025-06-04T18:37:35.000Z",
      "updatedAt": "2025-06-04T18:37:35.000Z"
    }
  ]
}
```

### 5. Get Tags for Item

Retrieves all tags associated with a specific item.

**Endpoint:** `GET /items/:itemId/tags`
**Auth:** Required

```bash
curl "http://127.0.0.1:4000/items/123e4567-e89b-12d3-a456-426614174000/tags" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response:**
```json
{
  "data": [
    {
      "id": "tag-1",
      "value": "urgent",
      "createdAt": "2025-06-04T18:37:35.000Z",
      "updatedAt": "2025-06-04T18:37:35.000Z"
    },
    {
      "id": "tag-2",
      "value": "review-needed",
      "createdAt": "2025-06-04T18:40:12.000Z",
      "updatedAt": "2025-06-04T18:40:12.000Z"
    }
  ]
}
```

### 6. Find Items by Tag

Finds all items in a project that have a specific tag.

**Endpoint:** `GET /projects/:projectId/tags/:tagValue/items`
**Auth:** Required

```bash
curl "http://127.0.0.1:4000/projects/123e4567-e89b-12d3-a456-426614174000/tags/urgent/items" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response:**
```json
{
  "data": [
    "item-id-1",
    "item-id-2",
    "item-id-3"
  ]
}
```

## Tag Validation Rules

- Tag names are required and cannot be empty
- Maximum length: 50 characters
- Allowed characters: letters, numbers, spaces, hyphens, and underscores
- Tags are automatically normalized to lowercase
- Duplicate tags on the same item are prevented

## Error Handling

All endpoints return appropriate HTTP status codes and error messages:

- `400 Bad Request` - Invalid input or validation errors
- `401 Unauthorized` - Missing or invalid authentication
- `404 Not Found` - Item not found
- `500 Internal Server Error` - Server-side errors

Example error response:
```json
{
  "code": "invalid_argument",
  "message": "Tag name cannot exceed 50 characters"
}
```

## Usage Examples

### Complete Tag Management Workflow

```bash
# 1. Create a tag for an item
curl -X POST "http://127.0.0.1:4000/tags" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"name": "urgent", "itemId": "item-123"}'

# 2. Add another tag to the same item
curl -X POST "http://127.0.0.1:4000/items/item-123/tags" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"tagName": "review-needed"}'

# 3. Get all tags for the item
curl "http://127.0.0.1:4000/items/item-123/tags" \
  -H "Authorization: Bearer YOUR_TOKEN"

# 4. Find all items with "urgent" tag
curl "http://127.0.0.1:4000/projects/project-123/tags/urgent/items" \
  -H "Authorization: Bearer YOUR_TOKEN"

# 5. Get project tag statistics
curl "http://127.0.0.1:4000/projects/project-123/tags" \
  -H "Authorization: Bearer YOUR_TOKEN"

# 6. Remove a tag from the item
curl -X DELETE "http://127.0.0.1:4000/items/item-123/tags" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"tagIds": ["tag-id-to-remove"]}'
```

## Architecture

The tag system follows a clean architecture pattern:

- **Controllers** (`tag.controller.ts`) - Handle HTTP requests and responses
- **Services** (`tag.service.ts`) - Business logic and validation
- **Repositories** (`cosmos-tag.repository.ts`) - Data access layer
- **DTOs** (`tag.dto.ts`) - Data transfer objects for API contracts

Tags are stored as embedded arrays within item documents in Cosmos DB, providing:
- ✅ High performance (no joins required)
- ✅ Atomic operations (tags updated with items)
- ✅ Scalable design (leverages Cosmos DB's document model)
- ✅ Consistent data (no orphaned tags)

## Testing

To test the tag functionality, you can use the provided curl examples above or create integration tests using the Encore.ts testing framework.
