# Canvas Node System

This directory contains the ReactFlow node system for the canvas feature. The system is designed with flexibility and maintainability in mind, using a base node component that handles common functionality while allowing specific node types to extend it.

## Architecture

### Base Components

- **BaseNode**: The core node component that handles common rendering and state management
- **NodeFactory**: A factory component for rendering the correct node type
- **Types**: TypeScript definitions for all node types and data structures

### Node Types

The system supports four main node types:

- **Trigger**: Entry point nodes (blue theme)
- **IGPT**: AI processing nodes (purple theme)  
- **Human**: Human review nodes (orange theme)
- **HTTP**: API call nodes (green theme)

## File Structure

```
nodes/
├── index.tsx          # Main exports and factory
├── types.ts           # TypeScript definitions
├── BaseNode.tsx       # Base node component
├── TriggerNode.tsx    # Trigger-specific node
├── IGPTNode.tsx       # IGPT-specific node
├── HumanNode.tsx      # Human-specific node
├── HTTPNode.tsx       # HTTP-specific node
├── nodes.css          # Node-specific styles
└── README.md          # This file
```

## Usage

### Basic Usage

```tsx
import { ReactFlow } from '@xyflow/react';
import { nodeTypes, createNodeData } from './nodes';

const nodes = [
  {
    id: '1',
    type: 'trigger',
    position: { x: 100, y: 100 },
    data: createNodeData('trigger', 'Email Trigger'),
  },
  {
    id: '2', 
    type: 'igpt',
    position: { x: 400, y: 100 },
    data: createNodeData('igpt', 'Extract Data', { isDraft: true }),
  },
];

<ReactFlow 
  nodes={nodes}
  nodeTypes={nodeTypes}
  // ... other props
/>
```

### Creating Node Data

Use the `createNodeData` helper function:

```tsx
// Basic node
const triggerData = createNodeData('trigger', 'My Trigger');

// Node with custom properties
const draftNode = createNodeData('igpt', 'AI Processing', {
  isDraft: true,
  config: { model: 'gpt-4' }
});
```

### Node Data Structure

All nodes inherit from `BaseNodeData`:

```tsx
interface BaseNodeData {
  id: string;
  type: NodeType;
  label: string;
  isDraft?: boolean;
  config?: Record<string, unknown>;
}
```

Each specific node type can extend this with additional properties:

```tsx
interface TriggerNodeData extends BaseNodeData {
  type: 'trigger';
  triggerType?: string;
}
```

## Features

### Visual States

- **Normal**: Standard appearance with type-specific colors
- **Selected**: Blue ring around the node
- **Hovered**: Subtle scale animation and shadow
- **Draft**: Dashed border with pulsing animation

### Connection Handles

- **Input Handle**: Left side (hidden for trigger nodes)
- **Output Handle**: Right side (all nodes)
- Handles are designed to be flexible for future conditional branching

### Theming

Each node type has its own color scheme:

- **Trigger**: Blue (`bg-blue-50`, `border-blue-200`, `text-blue-900`)
- **IGPT**: Purple (`bg-purple-50`, `border-purple-200`, `text-purple-900`)
- **Human**: Orange (`bg-orange-50`, `border-orange-200`, `text-orange-900`)
- **HTTP**: Green (`bg-green-50`, `border-green-200`, `text-green-900`)

## Extending the System

### Adding a New Node Type

1. **Add the type to `NodeType`**:

```tsx
export type NodeType = 'trigger' | 'igpt' | 'human' | 'http' | 'newtype';
```

2. **Create the data interface**:

```tsx
export interface NewTypeNodeData extends BaseNodeData {
  type: 'newtype';
  customField?: string;
}
```

3. **Create the component**:

```tsx
// NewTypeNode.tsx
export const NewTypeNode = memo<NewTypeNodeProps>((props) => {
  return <BaseNode {...props} />;
});
```

4. **Update the factory and exports**:

```tsx
// Add to nodeTypes object
export const nodeTypes = {
  // ... existing types
  newtype: NewTypeNode,
};

// Add to createNodeData switch statement
// Add to NodeFactory switch statement
```

### Customizing Node Appearance

To customize how a specific node type renders, override the BaseNode:

```tsx
export const CustomNode = memo<CustomNodeProps>(({ data, selected, isConnectable }) => {
  // Custom rendering logic
  return (
    <div className="custom-node">
      {/* Custom content */}
      <BaseNode data={data} selected={selected} isConnectable={isConnectable} />
    </div>
  );
});
```

## Future Considerations

- **Configuration Modals**: Double-click handling for node configuration
- **Conditional Branching**: Multiple output handles based on conditions
- **Node Validation**: Visual indicators for validation errors
- **Drag and Drop**: Adding new nodes from a palette
- **Persistence**: Saving and loading canvas state
