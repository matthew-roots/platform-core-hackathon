# Workflow Iterative Refinement System

## Overview

The LangGraph workflow system now supports iterative refinement of Serverless Workflow specifications. Instead of creating a new workflow from scratch each time, the system builds upon previous drafts, maintaining a complete history of changes.

## Key Features

### 1. **State Management for Workflow Drafts**

The `ConversationState` interface has been enhanced to track:
- **workflowDrafts**: Array of all generated workflow versions
- **currentWorkflowVersion**: Track which version is current
- Each draft includes:
  - `version`: Sequential version number
  - `generatedAt`: Timestamp of generation
  - `triggerMessage`: User message that triggered this version
  - `specification`: The complete workflow spec
  - `changes`: Array of changes made in this version
  - `refinementNotes`: Notes about refinements

### 2. **Intelligent Refinement Detection**

The system detects when users want to refine an existing workflow using keywords:
- Addition keywords: "add", "include", "also", "additionally"
- Modification keywords: "modify", "change", "update", "enhance"
- Extension keywords: "extend", "expand", "more", "another"
- Correction keywords: "forgot", "missed", "need"
- Enhancement keywords: "ensure", "handle", "consider"

### 3. **Version-Aware Workflow Generation**

The `generateServerlessWorkflowSpec` function now:
- Accepts an optional `previousSpec` parameter
- Uses different prompts for creation vs refinement
- Preserves existing functionality when refining
- Tracks and returns changes made
- Automatically increments version numbers

### 4. **Change Tracking and Changelog**

Every refinement includes:
- List of specific changes made
- Refinement notes explaining the context
- Complete changelog generation showing evolution
- Version comparison capabilities

## Implementation Details

### Modified Functions

1. **generateServerlessWorkflowSpec**
   - Now returns `{ spec, changes, refinementNotes }`
   - Accepts optional `previousSpec` parameter
   - Uses REFINEMENT MODE prompt when modifying existing specs
   - Extracts and parses CHANGES section from LLM response

2. **generateResponseNode & generateStreamingResponseNode**
   - Check for existing drafts before generation
   - Pass previous spec to generation function
   - Display refinement information in responses
   - Show changes in user-facing messages

### Helper Functions

1. **getLatestWorkflowDraft(state)**
   - Returns the most recent workflow draft
   - Provides version number and full specification

2. **detectRefinementIntent(message, state)**
   - Analyzes user message for refinement keywords
   - Checks if existing drafts exist
   - Returns boolean indicating refinement intent

3. **generateWorkflowChangelog(drafts)**
   - Creates formatted changelog of all versions
   - Shows changes, timestamps, and trigger messages
   - Useful for reviewing workflow evolution

## Usage Examples

### Initial Workflow Creation
```typescript
User: "Create an e-commerce order processing workflow"

System: Creates draft #1 with basic order processing states
Response: "I've created workflow draft #1..."
```

### First Refinement
```typescript
User: "Add error handling for payment failures"

System: 
- Retrieves draft #1
- Passes it to LLM with refinement prompt
- Creates draft #2 with error handling added
- Tracks changes: ["Added HandlePaymentError state", "Added compensation logic"]
Response: "I've refined workflow draft #2 based on draft #1..."
```

### Subsequent Refinements
```typescript
User: "Also include retry logic with exponential backoff"

System:
- Retrieves draft #2
- Refines it with retry logic
- Creates draft #3
- Shows cumulative improvements
Response: "I've refined workflow draft #3..."
```

## Prompt Engineering

### Creation Mode Prompt
```
CREATE MODE: Create a new Serverless Workflow specification from scratch.
Create a valid Serverless Workflow specification in JSON format...
```

### Refinement Mode Prompt
```
REFINEMENT MODE: You are MODIFYING an existing workflow specification...

EXISTING WORKFLOW SPECIFICATION:
[Previous spec JSON]

IMPORTANT REFINEMENT RULES:
1. PRESERVE the existing structure and logic unless explicitly asked to change
2. ADD new states, functions, or error handling as requested
3. MODIFY existing states only when specifically mentioned
4. EXTEND the workflow rather than replacing it
5. Keep all existing functionality intact
6. Track what you changed for transparency

The user's new request: "[User message]"

Based on this request, MODIFY the existing specification by:
- Adding new states if new steps are mentioned
- Adding new functions if new integrations are mentioned
- Enhancing error handling if issues are mentioned
- Adjusting transitions if flow changes are requested
- Adding data transformations if data handling is mentioned

After the JSON, provide a CHANGES section listing what was modified.
```

## Benefits

1. **Preserves User Intent**: Previous requirements aren't lost
2. **Incremental Improvement**: Build complexity gradually
3. **Change Visibility**: Users see exactly what changed
4. **Version Control**: Complete history of workflow evolution
5. **Reduced Token Usage**: Refine instead of regenerate
6. **Better Context**: LLM has full context of previous decisions

## Testing

The system includes comprehensive tests for:
- Draft retrieval and versioning
- Refinement intent detection
- Changelog generation
- Complete refinement flow simulation

## Future Enhancements

1. **Diff Visualization**: Show visual diff between versions
2. **Rollback Support**: Revert to previous versions
3. **Merge Capabilities**: Combine features from different drafts
4. **Conflict Resolution**: Handle conflicting refinements
5. **Template Library**: Save successful patterns for reuse