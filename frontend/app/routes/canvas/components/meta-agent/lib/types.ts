export interface IntelligenceMessage {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  timestamp: Date;
  isStreamComplete?: boolean;

  canvasContext?: CanvasContext;
  attachments?: FileAttachment[];
}

export interface WorkflowChunk {
  type: 'workflow_chunk';
  phase: 'metadata' | 'skeleton' | 'states' | 'functions' | 'validation' | 'complete';
  component: string;
  data: any;
  partialSpec: Partial<WorkflowSpecification>;
  progress: number;
  isValid: boolean;
  timestamp: number;
}

export interface WorkflowSpecification {
  id: string;
  name: string;
  description?: string;
  start?: string;
  specVersion?: string;
  version?: string;
  states: Array<{
    name: string;
    type: 'operation' | 'switch' | 'parallel' | 'foreach' | 'event' | 'callback' | 'inject';
    description?: string;
    transition?: string;
    branches?: any[];
    actions?: any[];
    conditions?: any[];
    dataConditions?: any[];
    eventConditions?: any[];
    defaultCondition?: any;
    onErrors?: any[];
    end?: boolean;
  }>;
  functions?: Array<{
    name: string;
    operation: string;
    type: string;
  }>;
  onErrors?: Array<{
    errorFilter?: string;
    transition?: string;
  }>;
}

export interface IntelligenceStreamOptions {
  apiUrl?: string;
  organizationId: string;
  userId: string;
  apiKey: string;
  sessionId?: string;
}


export interface CanvasContext {
  currentWorkflow?: WorkflowSpecification;
  nodes?: CanvasNode[];
  edges?: CanvasEdge[];
  viewport?: {
    x: number;
    y: number;
    zoom: number;
  };
  selectedNodeId?: string;
}

export interface FileAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  url?: string; // For uploaded files
  data?: ArrayBuffer; // For files being uploaded
}

export interface CanvasNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: Record<string, any>;
}

export interface CanvasEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
}
