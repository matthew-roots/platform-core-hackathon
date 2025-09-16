# UUID Generator Service

A simple Encore service that generates UUID v7 strings for applications requiring time-sortable unique identifiers.

## API Endpoints

### `GET /next`

Generates UUID v7 strings.

**Query Parameters:**

- `count` (optional): Number of UUIDs to generate (1-10, defaults to 1)

**Response:**

```json
{
  "uuids": ["01932b12-d8af-7890-b123-456789abcdef"]
}
```

**Examples:**

Generate a single UUID:

```bash
curl http://localhost:4000/uuidgen/next
```

Generate multiple UUIDs:

```bash
curl http://localhost:4000/uuidgen/next?count=5
```

**Error Responses:**

- `400 Bad Request`: If count is not between 1 and 10

## UUID v7 Features

- **Time-sortable**: UUIDs are lexicographically sortable by creation time
- **Better database performance**: Improved indexing compared to UUID v4
- **Monotonic ordering**: Ordered within the same millisecond
- **Standard format**: 36-character string with standard UUID structure

## Use Cases

- Primary keys for database records
- Distributed system identifiers  
- Event IDs that need time-based ordering
- Any scenario requiring unique, sortable identifiers
