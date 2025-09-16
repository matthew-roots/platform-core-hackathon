# Work Item Documents and Fields API

This document describes the new endpoints added to the work-item service for retrieving documents and fields associated with work items.

## New Endpoints

### 1. Get Item with Documents and Fields
**GET** `/items/:id/full`

Retrieves a work item with all its associated documents and optionally their fields.

Parameters:
- `id` (path): Work item ID
- `projectId` (query): Project ID for access validation
- `includeFields` (query, optional): Boolean to include fields in documents (default: false)

Response includes:
- Complete item data
- Array of documents with their metadata
- Fields for each document (if includeFields=true)

### 1a. Get Item with All Fields
**GET** `/items/:id/with-fields`

Retrieves a work item with all extracted fields from all its documents.

Parameters:
- `id` (path): Work item ID
- `projectId` (query): Project ID for access validation

Response includes:
- Complete item data
- Array of all fields from all documents (flattened)

### 1b. Get Item with Fields and Documents
**GET** `/items/:id/with-fields-and-documents`

Retrieves a work item with both all documents and all fields (separate arrays).

Parameters:
- `id` (path): Work item ID
- `projectId` (query): Project ID for access validation

Response includes:
- Complete item data
- Array of all documents with their metadata
- Array of all fields from all documents (flattened)

### 2. Get Item Documents
**GET** `/items/:id/documents`

Retrieves all documents associated with a specific work item.

Parameters:
- `id` (path): Work item ID
- `projectId` (query): Project ID for access validation
- `type` (query, optional): Filter by document type (pdf, image, text)
- `status` (query, optional): Filter by document status
- `includeFields` (query, optional): Include fields for each document

Response:
- Array of documents with metadata
- Total count of documents
- Optional fields for each document

### 3. Get Item Fields
**GET** `/items/:id/fields`

Retrieves all extracted fields for a specific work item.

Parameters:
- `id` (path): Work item ID
- `projectId` (query): Project ID for access validation
- `documentId` (query, optional): Filter by specific document
- `key` (query, optional): Filter by field key/name
- `type` (query, optional): Filter by field type

Response:
- Array of fields with their values and metadata
- Total count of fields
- Confidence scores and validation status

### 4. Get Specific Document
**GET** `/items/:itemId/documents/:id`

Retrieves a specific document by its ID.

Parameters:
- `itemId` (path): Work item ID
- `id` (path): Document ID
- `projectId` (query): Project ID for access validation
- `includeFields` (query, optional): Include fields for the document

Response:
- Complete document metadata
- Storage location information
- Fields (if requested)

## Data Models

### DocumentDto
```typescript
{
  id: string;
  itemId: string;
  tenantId: string;
  type: string;          // pdf, image, text, etc.
  name: string;
  mimeType?: string;
  size?: number;
  storageUri?: string;   // Blob storage location
  content?: string;      // Inline content for small docs
  status: string;        // pending, processing, completed
  pageCount?: number;
  language?: string;
  createdAt: Date;
  updatedAt: Date;
  processedAt?: Date;
  fields?: FieldDto[];   // When includeFields=true
}
```

### FieldDto
```typescript
{
  id: string;
  documentId: string;
  itemId: string;
  key: string;           // Field name
  type: string;          // string, number, date, etc.
  value: any;            // Extracted value
  confidence?: number;   // 0.0 to 1.0
  boundingBox?: any;     // Location in document
  pageNumber?: number;
  isValid: boolean;
  validationError?: string;
  createdAt: Date;
  updatedAt: Date;
  extractedAt?: Date;
  validatedAt?: Date;
}
```

## Usage Examples

### Get complete item data with documents and fields
```bash
curl -X GET "http://localhost:4000/items/{itemId}/full?projectId={projectId}&includeFields=true"
```

### Get all PDF documents for an item
```bash
curl -X GET "http://localhost:4000/items/{itemId}/documents?projectId={projectId}&type=pdf"
```

### Get all extracted fields for an item
```bash
curl -X GET "http://localhost:4000/items/{itemId}/fields?projectId={projectId}"
```

### Get a specific document with its fields
```bash
curl -X GET "http://localhost:4000/items/{itemId}/documents/{documentId}?projectId={projectId}&includeFields=true"
```

## Database Schema

The data is stored in the following tables in the `workflows` schema:
- `work_items` - Main item records
- `documents` - Document metadata and references
- `fields` - Extracted field data from documents

All endpoints require authentication and proper tenant/project access permissions.