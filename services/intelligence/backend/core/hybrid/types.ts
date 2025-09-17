/**
 * Hybrid Conversation System - Core Types
 * Pure functional types for the hybrid state and routing decisions
 */

import type { VectorQueryResult } from '../../../../../../services/knowledge-graph/backend/dto/vector.dto';

// Core conversation types
export interface ConversationTurn {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  metadata?: Record<string, any>;
}

export interface Topic {
  id: string;
  name: string;
  confidence: number;
  keywords: string[];
  parentTopic?: string;
}

export interface Goal {
  id: string;
  description: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  priority: number;
  dependencies?: string[];
}

// Knowledge types
export interface Entity {
  id: string;
  type: string;
  value: string;
  confidence: number;
  attributes?: Record<string, any>;
}

export interface Edge {
  source: string;
  target: string;
  type: string;
  weight: number;
  metadata?: Record<string, any>;
}

export interface Pattern {
  id: string;
  template: PatternTemplate;
  confidence: number;
  frequency: number;
  lastUsed: number;
}

export interface PatternTemplate {
  id: string;
  name: string;
  steps: PatternStep[];
  variables: Record<string, any>;
  conditions?: PatternCondition[];
}

export interface PatternStep {
  id: string;
  type: 'response' | 'action' | 'decision';
  content?: string;
  action?: {
    type: string;
    params: Record<string, any>;
  };
  next?: string;
}

export interface PatternCondition {
  field: string;
  operator: 'equals' | 'contains' | 'matches' | 'gt' | 'lt';
  value: any;
}

// Stream types
export interface StreamChunk {
  type: 'token' | 'action' | 'metadata' | 'complete' | 'error' | 'awaiting_clarification';
  content: string | null;
  metadata: {
    engine: 'simple' | 'complex' | 'pattern' | 'clarification';
    confidence?: number;
    latency?: number;
    node?: string;
    step?: number;
    [key: string]: any;
  };
  timestamp: number;
}

// Message types
export interface UserMessage {
  text: string;
  sessionId: string;
  messageId: string;
  timestamp: string;
  metadata?: {
    source?: 'web' | 'api' | 'websocket';
    userId?: string;
    previousMessageId?: string;
  };
}

export interface EnrichedMessage extends UserMessage {
  entities: Map<string, Entity>;
  context: SessionContext;
  patterns: Pattern[];
  embeddings: number[];
  complexity: number;
  ambiguity: number;
  features: MessageFeatures;
}

export interface MessageFeatures {
  requiresValidation: boolean;
  requiresRefinement: boolean;
  requiresWorkflow: boolean;
  requiresData: boolean;
  hasAmbiguity: boolean;
  isQuestion: boolean;
  isCommand: boolean;
  sentiment: 'positive' | 'negative' | 'neutral';
  intents: string[];
}

// Session types
export interface SessionContext {
  id: string;
  startedAt: string;
  turns: ConversationTurn[];
  topic?: Topic;
  goals: Goal[];
  userPreferences?: Record<string, any>;
  relationships?: Edge[];
}

// Routing types
export interface SimpleHandler {
  id: string;
  name: string;
  process: (message: EnrichedMessage) => Promise<SimpleResponse>;
}

export interface SimpleResponse {
  text: string;
  confidence: number;
  metadata?: Record<string, any>;
}

export interface GraphNode {
  id: string;
  handler: any; // Agent handler
  config?: Record<string, any>;
}

export interface GraphEdge {
  from: string;
  to?: string;
  condition?: (state: HybridState) => boolean;
  toMap?: Record<string, string>;
}

export interface GraphDefinition {
  nodes: GraphNode[];
  edges: GraphEdge[];
  entryPoint: string;
}

export interface DialogueTree {
  id: string;
  root: DialogueNode;
  context: Record<string, any>;
}

export interface DialogueNode {
  id: string;
  type: 'question' | 'answer' | 'action';
  content: string;
  options?: DialogueOption[];
  children?: DialogueNode[];
  expectedResponses?: string[];
}

export interface DialogueOption {
  id: string;
  label: string;
  value: any;
  nextNodeId?: string;
}

export type RouteDecision = 
  | { type: 'simple'; handler: SimpleHandler }
  | { type: 'complex'; graph: GraphDefinition }
  | { type: 'pattern'; template: PatternTemplate }
  | { type: 'clarification'; tree: DialogueTree };

// Main hybrid state
export interface HybridState {
  readonly conversation: {
    turns: ConversationTurn[];
    topic: Topic | null;
    goals: Goal[];
    confidence: number;
  };
  readonly knowledge: {
    entities: Map<string, Entity>;
    relationships: Edge[];
    patterns: Pattern[];
    embeddings: number[] | null;
  };
  readonly routing: {
    decision: RouteDecision | null;
    complexity: number;
    ambiguity: number;
    features: MessageFeatures | null;
  };
  readonly stream: {
    chunks: StreamChunk[];
    position: number;
    backpressure: boolean;
  };
}

// Response types
export interface ConversationResponse {
  sessionId: string;
  messageId: string;
  response: {
    text: string;
    confidence: number;
    engine: string;
  };
  knowledge: {
    entitiesExtracted: number;
    patternsMatched: number;
    contextUpdated: boolean;
  };
  metrics: {
    firstTokenMs: number;
    totalTokens: number;
    completionMs: number;
  };
}

// Error types
export class TimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TimeoutError';
  }
}

export class RoutingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RoutingError';
  }
}