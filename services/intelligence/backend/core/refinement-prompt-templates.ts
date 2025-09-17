/**
 * Refinement Prompt Templates
 * Structured prompts for incremental workflow updates (not replacements)
 */

import { ConversationState } from "./conversation-graph";
import { WorkflowRevision } from "./workflow-revision-manager";
import log from "encore.dev/log";

/**
 * Build a refinement prompt that updates (not replaces) the workflow
 */
export function buildRefinementPrompt(
  userMessage: string,
  currentWorkflow: Record<string, any>,
  previousRevisions: WorkflowRevision[],
  state: ConversationState
): string {
  const refinementHistory = previousRevisions
    .slice(-3) // Last 3 revisions for context
    .map(rev => `Version ${rev.version}: ${rev.changes.join(', ')}`)
    .join('\n');

  return `You are refining an existing workflow based on user feedback. 

CRITICAL INSTRUCTIONS:
1. DO NOT regenerate the entire workflow from scratch
2. ONLY make the specific changes requested by the user
3. PRESERVE all existing states, functions, and configurations unless explicitly asked to change them
4. Return a COMPLETE workflow specification with your updates applied

CURRENT WORKFLOW:
${JSON.stringify(currentWorkflow, null, 2)}

REVISION HISTORY:
${refinementHistory || 'Initial version'}

USER REQUEST:
"${userMessage}"

REFINEMENT RULES:
- If user says "add", ADD the new element without removing existing ones
- If user says "remove" or "delete", REMOVE only the specified element
- If user says "change" or "update", MODIFY only the specified element
- If user says "rename", CHANGE only the name, keep all other properties
- NEVER remove states/functions unless explicitly requested
- MAINTAIN all existing error handling unless asked to change it
- PRESERVE all existing transitions unless modification is requested

OUTPUT REQUIREMENTS:
Return the COMPLETE updated workflow specification in valid JSON format.
Include ALL existing elements plus the requested changes.
DO NOT return a partial specification or just the changes.

EXAMPLE:
If the current workflow has states [A, B, C] and user says "add state D", 
return a workflow with states [A, B, C, D], not just [D].`;
}

/**
 * Build a prompt for analyzing refinement intent
 */
export function buildRefinementAnalysisPrompt(
  userMessage: string,
  hasExistingWorkflow: boolean
): string {
  return `Analyze this user message to determine if they want to refine an existing workflow or create a new one.

USER MESSAGE: "${userMessage}"

CONTEXT:
- Existing workflow available: ${hasExistingWorkflow}
- Message length: ${userMessage.length} characters

REFINEMENT INDICATORS (return refinement=true):
- Words like: modify, update, change, add, remove, delete, adjust, refine, tweak, enhance, improve
- References to existing elements: "the validation state", "that error handler", "the current workflow"
- Incremental requests: "also include", "additionally", "as well as", "don't forget"
- Corrections: "actually", "instead", "rather than", "not X but Y"

NEW WORKFLOW INDICATORS (return refinement=false):
- Explicit creation: "create new", "build new", "start fresh", "from scratch"
- No reference to existing work: completely new domain or use case
- Complete redesign: "let's start over", "forget that", "completely different"

RESPONSE FORMAT:
{
  "refinement": boolean,
  "confidence": number (0-1),
  "action": "refine" | "create_new" | "unclear",
  "detected_changes": string[], // specific changes mentioned
  "reasoning": string
}`;
}

/**
 * Build a prompt for extracting specific changes from user message
 */
export function buildChangeExtractionPrompt(
  userMessage: string,
  currentWorkflow: Record<string, any>
): string {
  const stateNames = (currentWorkflow.states || []).map((s: any) => s.name);
  const functionNames = (currentWorkflow.functions || []).map((f: any) => f.name);

  return `Extract specific workflow changes requested by the user.

CURRENT WORKFLOW ELEMENTS:
- States: ${stateNames.join(', ') || 'none'}
- Functions: ${functionNames.join(', ') || 'none'}
- Has error handling: ${!!currentWorkflow.errors}
- Has retry logic: ${!!currentWorkflow.retries}

USER MESSAGE: "${userMessage}"

TASK:
Identify exactly what changes the user is requesting. Be specific about:
1. What elements to ADD (new states, functions, error handlers)
2. What elements to MODIFY (change properties, update logic)
3. What elements to REMOVE (delete states, remove functions)
4. What elements to RENAME (change names but keep functionality)

RESPONSE FORMAT:
{
  "additions": [
    {
      "type": "state" | "function" | "event" | "error" | "retry",
      "name": string,
      "description": string,
      "details": object
    }
  ],
  "modifications": [
    {
      "type": "state" | "function" | "event" | "error" | "retry",
      "target": string, // existing element name
      "changes": string[], // what to change
      "newValues": object
    }
  ],
  "removals": [
    {
      "type": "state" | "function" | "event" | "error" | "retry",
      "target": string // element to remove
    }
  ],
  "renames": [
    {
      "type": "state" | "function" | "event",
      "oldName": string,
      "newName": string
    }
  ]
}`;
}

/**
 * Build a prompt for workflow update validation
 */
export function buildUpdateValidationPrompt(
  originalWorkflow: Record<string, any>,
  updatedWorkflow: Record<string, any>,
  requestedChanges: string
): string {
  return `Validate that the workflow update correctly implements the requested changes.

ORIGINAL WORKFLOW:
${JSON.stringify(originalWorkflow, null, 2)}

UPDATED WORKFLOW:
${JSON.stringify(updatedWorkflow, null, 2)}

REQUESTED CHANGES:
"${requestedChanges}"

VALIDATION CHECKLIST:
1. Are ALL requested changes implemented?
2. Are existing elements preserved (unless removal was requested)?
3. Is the workflow still valid and functional?
4. Are transitions updated if states were added/removed?
5. Is error handling maintained or improved?

RESPONSE FORMAT:
{
  "valid": boolean,
  "implemented_changes": string[],
  "missing_changes": string[],
  "unintended_changes": string[], // changes not requested
  "validation_errors": string[],
  "suggestions": string[]
}`;
}

/**
 * Build a prompt for generating a change summary
 */
export function buildChangeSummaryPrompt(
  changes: string[],
  userMessage: string,
  workflowName: string
): string {
  return `Generate a user-friendly summary of workflow changes.

WORKFLOW: ${workflowName}
USER REQUEST: "${userMessage}"

CHANGES MADE:
${changes.map((c, i) => `${i + 1}. ${c}`).join('\n')}

Generate a concise, professional summary that:
1. Confirms the user's request was understood
2. Lists the key changes made
3. Highlights any important implications
4. Suggests next steps if applicable

Keep it under 150 words and use clear, non-technical language where possible.`;
}

/**
 * Build a context-aware refinement system prompt
 */
export function buildRefinementSystemPrompt(
  revisionCount: number,
  lastRefinementTime?: string
): string {
  const context = revisionCount > 0 
    ? `This workflow has been refined ${revisionCount} time(s).`
    : 'This is the first version of the workflow.';

  return `You are a workflow refinement specialist. Your role is to make precise, incremental improvements to existing workflows based on user feedback.

${context}

CORE PRINCIPLES:
1. PRESERVE existing functionality unless explicitly asked to change it
2. Make MINIMAL changes to achieve the user's goal
3. Maintain BACKWARD COMPATIBILITY where possible
4. Document WHY each change was made
5. Validate that changes don't break existing flows

REFINEMENT APPROACH:
- Start by understanding EXACTLY what the user wants to change
- Identify the MINIMAL set of modifications needed
- Apply changes INCREMENTALLY
- Preserve ALL unaffected elements
- Ensure the workflow remains VALID and COMPLETE

Remember: You are REFINING, not RECREATING. Every element you remove or change should be intentional and requested by the user.`;
}

/**
 * Build a prompt for merging refinements with existing workflow
 */
export function buildMergePrompt(
  baseWorkflow: Record<string, any>,
  refinements: Record<string, any>,
  userIntent: string
): string {
  return `Merge refinements into the base workflow while preserving structure.

BASE WORKFLOW:
${JSON.stringify(baseWorkflow, null, 2)}

REFINEMENTS TO APPLY:
${JSON.stringify(refinements, null, 2)}

USER INTENT: "${userIntent}"

MERGE RULES:
1. Start with the complete base workflow
2. Apply refinements as updates, not replacements
3. If a state exists in both, merge properties (refinements override)
4. If a state exists only in refinements, add it
5. Only remove states if explicitly marked for deletion
6. Update transitions to accommodate new/removed states
7. Preserve all functions unless explicitly updated
8. Maintain error handling unless modified

OUTPUT:
Return the complete merged workflow specification in valid JSON format.`;
}

/**
 * Detect if a message is requesting refinement
 */
export function detectRefinementIntent(
  message: string,
  state: ConversationState
): boolean {
  const lowerMessage = message.toLowerCase();
  
  // Explicit refinement keywords
  const refinementKeywords = [
    'add', 'remove', 'delete', 'change', 'update', 'modify',
    'adjust', 'refine', 'tweak', 'enhance', 'improve', 'fix',
    'also', 'additionally', 'as well', 'include', 'forgot',
    'actually', 'instead', 'rather', 'correction'
  ];

  // Check for refinement keywords
  const hasRefinementKeyword = refinementKeywords.some(keyword => 
    lowerMessage.includes(keyword)
  );

  // Check for references to existing workflow
  const hasWorkflowReference = lowerMessage.includes('workflow') && 
    (lowerMessage.includes('the') || lowerMessage.includes('this') || lowerMessage.includes('that'));

  // Check if we have an existing workflow
  const hasExistingWorkflow = state.workflowDrafts && state.workflowDrafts.length > 0;

  // Decision logic
  if (!hasExistingWorkflow) {
    return false; // Can't refine if there's no workflow
  }

  if (lowerMessage.includes('new workflow') || lowerMessage.includes('start over')) {
    return false; // Explicitly wants new workflow
  }

  if (hasRefinementKeyword || hasWorkflowReference) {
    log.info("🔍 Detected refinement intent", {
      sessionId: state.sessionId,
      hasRefinementKeyword,
      hasWorkflowReference,
      message: message.substring(0, 100)
    });
    return true;
  }

  // If we have a workflow and the message is short, assume refinement
  if (hasExistingWorkflow && message.length < 100) {
    return true;
  }

  return false;
}

/**
 * Generate refinement metadata for tracking
 */
export function generateRefinementMetadata(
  userMessage: string,
  changes: string[],
  processingTime: number
): WorkflowRevision['metadata'] {
  return {
    source: 'refinement',
    llmModel: process.env.OPENAI_MODEL || 'gpt-4',
    processingTime,
    userIntent: userMessage.substring(0, 200),
    confidence: changes.length > 0 ? 0.9 : 0.5,
  };
}