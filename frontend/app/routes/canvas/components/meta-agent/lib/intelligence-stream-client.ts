/**
 * WebSocket streaming client for the Intelligence service
 * This is a thin wrapper around WebSocket since the Encore-generated client
 * doesn't include the intelligence service endpoints yet.
 */

export interface IntelligenceMessage {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  timestamp: Date;
  isStreamComplete?: boolean;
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
  tenantId: string;
  userId: string;
  apiKey: string;
  sessionId?: string;
}

export class IntelligenceStreamClient {
  private ws: WebSocket | null = null;
  private options: Required<IntelligenceStreamOptions>;
  private messageHandlers: Set<(message: IntelligenceMessage) => void> = new Set();
  private workflowHandlers: Set<(workflow: WorkflowSpecification) => void> = new Set();
  private workflowChunkHandlers: Set<(chunk: WorkflowChunk) => void> = new Set();
  private errorHandlers: Set<(error: Error) => void> = new Set();
  private connectionHandlers: Set<(connected: boolean) => void> = new Set();
  private currentMessage: string = '';
  private currentMessageId: string = '';  // Store consistent ID for streaming message
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;

  constructor(options: IntelligenceStreamOptions) {
    // Use window.location for WebSocket URL to work with proxies
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;

    this.options = {
      apiUrl: options.apiUrl || `${protocol}//${host}`,
      sessionId: this.generateSessionId(),
      ...options,
    };
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  public sendMessage(content: string, conversationStep: string = 'refinement', workflowId?: string): void {
    // Close existing connection if any
    if (this.ws) {
      this.ws.close();
    }

    // Create new WebSocket connection with message and API key in query params
    const params = new URLSearchParams({
      session_id: this.options.sessionId,
      tenant_id: this.options.tenantId,
      user_id: this.options.userId,
      message: content,
      conversation_step: conversationStep,
      api_key: this.options.apiKey  // Add API key to query params since browser WebSocket doesn't support headers
    });

    // Add workflow ID if refining an existing workflow
    if (workflowId && conversationStep === 'refinement') {
      params.append('workflow_id', workflowId);
    }

    // Build WebSocket URL - connect directly to backend port 4000
    // In production, this should come from an environment variable
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    // const wsHost = process.env.REACT_APP_WS_HOST || 'localhost:4000';
    const wsHost = 'localhost:4000';
    const wsUrl = `${wsProtocol}//${wsHost}/intelligence/websocket/stream?${params.toString()}`;

    this.ws = new WebSocket(wsUrl);

    // Set up WebSocket handlers
    this.ws.onopen = () => {
      console.log('Intelligence WebSocket connected for message');
      this.notifyConnectionHandlers(true);
      this.reconnectAttempts = 0;

      // Notify handlers of user message
      const userMessage: IntelligenceMessage = {
        id: this.generateMessageId(),
        content,
        role: 'user',
        timestamp: new Date(),
        isStreamComplete: true,
      };
      this.notifyMessageHandlers(userMessage);
    };

    this.ws.onmessage = (event) => {
      try {
        // console.log('WebSocket message received:', event.data);
        const data = JSON.parse(event.data);
        this.handleStreamChunk(data);
      } catch (error) {
        console.error('Failed to parse WebSocket message:', error, 'Raw data:', event.data);
      }
    };

    this.ws.onclose = (event) => {
      console.log('Intelligence WebSocket disconnected', {
        code: event.code,
        reason: event.reason,
        wasClean: event.wasClean
      });
      this.notifyConnectionHandlers(false);
    };

    this.ws.onerror = (error) => {
      console.error('Intelligence WebSocket error:', error);
      this.notifyErrorHandlers(new Error('WebSocket connection failed'));
    };
  }

  private handleStreamChunk(chunk: any) {
    console.log('Processing chunk:', {
      type: chunk.type,
      hasDelta: !!chunk.delta,
      hasContent: !!chunk.content,
      finished: chunk.finished,
      hasWorkflowSpec: !!chunk.workflowSpec,
      hasWorkflowChunk: !!chunk.workflowChunk,
      action: chunk.action
    });

    // Handle workflow chunks (new enhanced streaming)
    if (chunk.type === 'workflow_chunk' && chunk.workflowChunk) {
      console.log('Processing workflow chunk:', chunk.workflowChunk);
      this.notifyWorkflowChunkHandlers(chunk.workflowChunk);
      // Don't return - also process any text content
    }

    // Handle text streaming chunks from the intelligence service
    if (chunk.delta || chunk.type === 'text' || chunk.content) {
      // Generate ID only for the first chunk
      if (!this.currentMessageId) {
        this.currentMessageId = this.generateMessageId();
      }

      if (chunk.delta) {
        this.currentMessage += chunk.delta;
      } else if (chunk.content && !this.currentMessage) {
        // Handle content without delta
        this.currentMessage = chunk.content;
      }

      const message: IntelligenceMessage = {
        id: this.currentMessageId,  // Use consistent ID
        content: this.currentMessage,
        role: 'assistant',
        timestamp: new Date(),
        isStreamComplete: false,
      };

      this.notifyMessageHandlers(message);
    }

    if (chunk.finished) {
      console.log('Final chunk received, content length:', this.currentMessage.length || chunk.content?.length || 0);

      // Use the same ID for the final message
      const finalMessage: IntelligenceMessage = {
        id: this.currentMessageId || this.generateMessageId(),
        content: this.currentMessage || chunk.content || '',
        role: 'assistant',
        timestamp: new Date(),
        isStreamComplete: true,
      };

      this.notifyMessageHandlers(finalMessage);

      // Reset for next message
      this.currentMessage = '';
      this.currentMessageId = '';

      // Handle workflow spec if present
      if (chunk.workflowSpec) {
        console.log('Workflow spec received:', chunk.workflowSpec);
        const spec = chunk.workflowSpec.fullSpec || chunk.workflowSpec;
        this.notifyWorkflowHandlers(spec);
      }

      // Close connection after message is complete
      if (this.ws) {
        this.ws.close();
      }
    }

    // Handle errors
    if (chunk.error) {
      this.notifyErrorHandlers(new Error(chunk.error));
    }
  }

  private generateMessageId(): string {
    return `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  public clearChat(): void {
    // Generate new session ID to clear chat
    this.options.sessionId = this.generateSessionId();
    this.currentMessage = '';

    if (this.ws) {
      this.ws.close();
    }
  }

  public onMessage(handler: (message: IntelligenceMessage) => void): () => void {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  public onWorkflow(handler: (workflow: WorkflowSpecification) => void): () => void {
    this.workflowHandlers.add(handler);
    return () => this.workflowHandlers.delete(handler);
  }

  public onWorkflowChunk(handler: (chunk: WorkflowChunk) => void): () => void {
    this.workflowChunkHandlers.add(handler);
    return () => this.workflowChunkHandlers.delete(handler);
  }

  public onError(handler: (error: Error) => void): () => void {
    this.errorHandlers.add(handler);
    return () => this.errorHandlers.delete(handler);
  }

  public onConnectionChange(handler: (connected: boolean) => void): () => void {
    this.connectionHandlers.add(handler);
    return () => this.connectionHandlers.delete(handler);
  }

  private notifyMessageHandlers(message: IntelligenceMessage) {
    this.messageHandlers.forEach(handler => {
      try {
        handler(message);
      } catch (error) {
        console.error('Error in message handler:', error);
      }
    });
  }

  private notifyWorkflowHandlers(workflow: WorkflowSpecification) {
    this.workflowHandlers.forEach(handler => {
      try {
        handler(workflow);
      } catch (error) {
        console.error('Error in workflow handler:', error);
      }
    });
  }

  private notifyWorkflowChunkHandlers(chunk: WorkflowChunk) {
    this.workflowChunkHandlers.forEach(handler => {
      try {
        handler(chunk);
      } catch (error) {
        console.error('Error in workflow chunk handler:', error);
      }
    });
  }

  private notifyErrorHandlers(error: Error) {
    this.errorHandlers.forEach(handler => {
      try {
        handler(error);
      } catch (error) {
        console.error('Error in error handler:', error);
      }
    });
  }

  private notifyConnectionHandlers(connected: boolean) {
    this.connectionHandlers.forEach(handler => {
      try {
        handler(connected);
      } catch (error) {
        console.error('Error in connection handler:', error);
      }
    });
  }

  public disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  public get sessionId(): string {
    return this.options.sessionId;
  }

  public get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}

// IntelligenceStreamOptions is already exported as an interface above
