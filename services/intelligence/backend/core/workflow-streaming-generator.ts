import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { WorkflowSpecification } from '../dto/intelligence.dto';

export interface WorkflowChunk {
  type: 'workflow_chunk';
  phase: 'metadata' | 'skeleton' | 'states' | 'functions' | 'validation' | 'complete';
  component: string;
  data: any;
  partialSpec: Partial<WorkflowSpecification>;
  progress: number;
  isValid: boolean;
  timestamp: number;
  revisionInfo?: {
    version: number;
    parentVersion?: number;
    changes: string[];
    isIncremental: boolean;
    baseWorkflowId?: string;
  };
}

export interface WorkflowStreamingOptions {
  maxTokensPerPhase: number;
  timeoutPerPhase: number;
  enableFallbacks: boolean;
  validateIncremental: boolean;
}

export class WorkflowStreamingGenerator {
  private llm: ChatOpenAI;
  private options: WorkflowStreamingOptions;
  private partialSpec: Partial<WorkflowSpecification> = {};
  
  constructor(llm: ChatOpenAI, options: Partial<WorkflowStreamingOptions> = {}) {
    this.llm = llm;
    this.options = {
      maxTokensPerPhase: 300,
      timeoutPerPhase: 3000,
      enableFallbacks: true,
      validateIncremental: true,
      ...options
    };
  }

  async *generateStreamingWorkflow(
    userMessage: string,
    conversationHistory: string[]
  ): AsyncIterableIterator<WorkflowChunk> {
    try {
      // Phase 1: Generate metadata immediately (fastest response)
      yield* this.generateMetadataPhase(userMessage);
      
      // Phase 2: Generate workflow skeleton
      yield* this.generateSkeletonPhase(userMessage, conversationHistory);
      
      // Phase 3: Generate states progressively
      yield* this.generateStatesPhase(userMessage);
      
      // Phase 4: Generate functions and integrations
      yield* this.generateFunctionsPhase();
      
      // Phase 5: Generate error handling
      yield* this.generateErrorHandlingPhase();
      
      // Phase 6: Final validation and completion
      yield* this.generateValidationPhase();
      
    } catch (error) {
      if (this.options.enableFallbacks) {
        yield* this.generateFallbackWorkflow(userMessage, error as Error);
      } else {
        throw error;
      }
    }
  }

  private async *generateMetadataPhase(userMessage: string): AsyncIterableIterator<WorkflowChunk> {
    const prompt = `Based on this user request, generate ONLY the basic metadata for a workflow:
    
User: "${userMessage}"

Respond with JSON containing:
- id: short kebab-case identifier
- name: human readable name
- description: brief description
- version: "1.0.0"
- specVersion: "0.8"

Example:
{
  "id": "customer-onboarding",
  "name": "Customer Onboarding Process",
  "description": "Automated customer registration and setup workflow",
  "version": "1.0.0",
  "specVersion": "0.8"
}`;

    try {
      const response = await this.llm.invoke([
        new SystemMessage("You are a workflow metadata generator. Respond only with valid JSON."),
        new HumanMessage(prompt)
      ], {
        maxTokens: this.options.maxTokensPerPhase,
        timeout: this.options.timeoutPerPhase
      });

      const metadata = JSON.parse(response.content as string);
      this.partialSpec = { ...this.partialSpec, ...metadata };

      yield {
        type: 'workflow_chunk',
        phase: 'metadata',
        component: 'metadata',
        data: metadata,
        partialSpec: this.partialSpec,
        progress: 15,
        isValid: true,
        timestamp: Date.now()
      };
    } catch (error) {
      // Fallback metadata
      const fallbackMetadata = {
        id: this.generateIdFromMessage(userMessage),
        name: this.extractNameFromMessage(userMessage),
        description: `Workflow for: ${userMessage.slice(0, 100)}`,
        version: "1.0.0",
        specVersion: "0.8"
      };
      
      this.partialSpec = { ...this.partialSpec, ...fallbackMetadata };
      
      yield {
        type: 'workflow_chunk',
        phase: 'metadata',
        component: 'metadata_fallback',
        data: fallbackMetadata,
        partialSpec: this.partialSpec,
        progress: 15,
        isValid: true,
        timestamp: Date.now()
      };
    }
  }

  private async *generateSkeletonPhase(
    userMessage: string, 
    conversationHistory: string[]
  ): AsyncIterableIterator<WorkflowChunk> {
    const prompt = `Create a workflow skeleton structure for: "${userMessage}"

Based on the conversation context: ${conversationHistory.slice(-3).join('\n')}

Generate a JSON with basic workflow structure:
{
  "start": "state_name",
  "states": [
    {
      "name": "start_state",
      "type": "operation",
      "transition": "next_state"
    }
  ]
}

Keep it simple with 3-5 main states only.`;

    try {
      const response = await this.llm.invoke([
        new SystemMessage("Generate workflow skeleton. Focus on high-level flow, not details."),
        new HumanMessage(prompt)
      ], {
        maxTokens: this.options.maxTokensPerPhase,
        timeout: this.options.timeoutPerPhase
      });

      const skeleton = JSON.parse(response.content as string);
      this.partialSpec = { ...this.partialSpec, ...skeleton };

      yield {
        type: 'workflow_chunk',
        phase: 'skeleton',
        component: 'structure',
        data: skeleton,
        partialSpec: this.partialSpec,
        progress: 35,
        isValid: this.validatePartialSpec(),
        timestamp: Date.now()
      };
    } catch (error) {
      // Generate fallback skeleton
      const fallbackSkeleton = this.generateFallbackSkeleton(userMessage);
      this.partialSpec = { ...this.partialSpec, ...fallbackSkeleton };
      
      yield {
        type: 'workflow_chunk',
        phase: 'skeleton',
        component: 'structure_fallback',
        data: fallbackSkeleton,
        partialSpec: this.partialSpec,
        progress: 35,
        isValid: true,
        timestamp: Date.now()
      };
    }
  }

  private async *generateStatesPhase(userMessage: string): AsyncIterableIterator<WorkflowChunk> {
    const states = this.partialSpec.states || [];
    
    for (let i = 0; i < states.length; i++) {
      const state = states[i];
      const prompt = `Enhance this workflow state with details:
      
State: ${JSON.stringify(state)}
User Request: "${userMessage}"

Add:
- actions: array of operations
- actionMode: "sequential" or "parallel"  
- usedForCompensation: false
- metadata: {}

Return enhanced state as JSON.`;

      try {
        const response = await this.llm.invoke([
          new SystemMessage("Enhance workflow state with implementation details."),
          new HumanMessage(prompt)
        ], {
          maxTokens: this.options.maxTokensPerPhase,
          timeout: this.options.timeoutPerPhase
        });

        const enhancedState = JSON.parse(response.content as string);
        
        // Update state in partial spec
        if (this.partialSpec.states) {
          this.partialSpec.states[i] = enhancedState;
        }

        yield {
          type: 'workflow_chunk',
          phase: 'states',
          component: `state_${state.name}`,
          data: enhancedState,
          partialSpec: this.partialSpec,
          progress: 35 + ((i + 1) / states.length) * 30,
          isValid: this.validatePartialSpec(),
          timestamp: Date.now()
        };
      } catch (error) {
        // Keep original state if enhancement fails
        yield {
          type: 'workflow_chunk',
          phase: 'states',
          component: `state_${state.name}_fallback`,
          data: state,
          partialSpec: this.partialSpec,
          progress: 35 + ((i + 1) / states.length) * 30,
          isValid: true,
          timestamp: Date.now()
        };
      }
    }
  }

  private async *generateFunctionsPhase(): AsyncIterableIterator<WorkflowChunk> {
    const functions = this.extractRequiredFunctions();
    
    for (let i = 0; i < functions.length; i++) {
      const func = functions[i];
      
      const enhancedFunction = {
        name: func.name,
        operation: func.operation,
        type: func.type || "rest",
        metadata: {}
      };

      yield {
        type: 'workflow_chunk',
        phase: 'functions',
        component: `function_${func.name}`,
        data: enhancedFunction,
        partialSpec: { 
          ...this.partialSpec, 
          functions: [...(this.partialSpec.functions || []), enhancedFunction]
        },
        progress: 65 + ((i + 1) / functions.length) * 20,
        isValid: true,
        timestamp: Date.now()
      };
    }
  }

  private async *generateErrorHandlingPhase(): AsyncIterableIterator<WorkflowChunk> {
    const errorHandling = {
      onErrors: [
        {
          errorFilter: ".*",
          transition: "error_handler"
        }
      ]
    };

    this.partialSpec.onErrors = errorHandling.onErrors;

    yield {
      type: 'workflow_chunk',
      phase: 'validation',
      component: 'error_handling',
      data: errorHandling,
      partialSpec: this.partialSpec,
      progress: 85,
      isValid: true,
      timestamp: Date.now()
    };
  }

  private async *generateValidationPhase(): AsyncIterableIterator<WorkflowChunk> {
    // Final validation and completion
    const isValid = this.validateCompleteSpec();
    
    yield {
      type: 'workflow_chunk',
      phase: 'complete',
      component: 'final_spec',
      data: this.partialSpec,
      partialSpec: this.partialSpec,
      progress: 100,
      isValid,
      timestamp: Date.now()
    };
  }

  private async *generateFallbackWorkflow(
    userMessage: string, 
    error: Error
  ): AsyncIterableIterator<WorkflowChunk> {
    const fallbackSpec = {
      id: this.generateIdFromMessage(userMessage),
      name: this.extractNameFromMessage(userMessage),
      description: `Fallback workflow: ${userMessage}`,
      version: "1.0.0",
      specVersion: "0.8",
      start: "main_task",
      states: [
        {
          name: "main_task",
          type: "operation",
          actions: [
            {
              name: "execute_task",
              functionRef: { refName: "main_function" }
            }
          ],
          transition: "end"
        },
        {
          name: "end",
          type: "operation",
          end: true
        }
      ],
      functions: [
        {
          name: "main_function",
          operation: "specs/placeholder.json#/execute",
          type: "rest"
        }
      ]
    };

    this.partialSpec = fallbackSpec;

    yield {
      type: 'workflow_chunk',
      phase: 'complete',
      component: 'fallback_complete',
      data: fallbackSpec,
      partialSpec: fallbackSpec,
      progress: 100,
      isValid: true,
      timestamp: Date.now()
    };
  }

  private validatePartialSpec(): boolean {
    if (!this.options.validateIncremental) return true;
    
    // Basic validation - has required fields
    return !!(
      this.partialSpec.id && 
      this.partialSpec.name && 
      this.partialSpec.specVersion
    );
  }

  private validateCompleteSpec(): boolean {
    return !!(
      this.partialSpec.id &&
      this.partialSpec.name &&
      this.partialSpec.specVersion &&
      this.partialSpec.start &&
      this.partialSpec.states &&
      this.partialSpec.states.length > 0
    );
  }

  private generateIdFromMessage(message: string): string {
    return message
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, '-')
      .slice(0, 30);
  }

  private extractNameFromMessage(message: string): string {
    // Simple extraction - capitalize first word
    return message.charAt(0).toUpperCase() + message.slice(1, 50);
  }

  private generateFallbackSkeleton(userMessage: string) {
    return {
      start: "main_task",
      states: [
        {
          name: "main_task",
          type: "operation",
          transition: "end"
        },
        {
          name: "end",
          type: "operation",
          end: true
        }
      ]
    };
  }

  private extractRequiredFunctions(): Array<{name: string, operation: string, type: string}> {
    // Extract function references from states
    const functions = [];
    const states = this.partialSpec.states || [];
    
    for (const state of states) {
      if (state.actions) {
        for (const action of state.actions) {
          if (action.functionRef) {
            functions.push({
              name: action.functionRef.refName || `${state.name}_function`,
              operation: `specs/${action.functionRef.refName || state.name}.json#/execute`,
              type: "rest"
            });
          }
        }
      }
    }
    
    return functions;
  }
}