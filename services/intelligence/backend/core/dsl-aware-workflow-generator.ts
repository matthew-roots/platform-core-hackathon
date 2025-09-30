/**
 * DSL-Aware Workflow Generator
 * 
 * Generates Serverless Workflow specifications using dynamic DSL reference.
 * Replaces hardcoded workflow generation with DSL-driven approach.
 */

import { ChatOpenAI } from "@langchain/openai";
import { SystemMessage, HumanMessage, BaseMessage } from "@langchain/core/messages";
import log from "encore.dev/log";
import { dslReferenceManager, type DSLReference, type DSLTaskDefinition } from "./dsl-reference-manager";
import type { ConversationState } from "./conversation-graph";
import type { ProgressiveWorkflowChunk } from "./streaming-workflow-generator";

export interface DSLAwareGeneratorConfig {
  temperature?: number;
  maxRetries?: number;
  timeout?: number;
  streaming?: boolean;
}

export class DSLAwareWorkflowGenerator {
  private dslReference: DSLReference | null = null;
  private config: DSLAwareGeneratorConfig;

  constructor(config: DSLAwareGeneratorConfig = {}) {
    this.config = {
      temperature: config.temperature ?? 0.3,
      maxRetries: config.maxRetries ?? 3,
      timeout: config.timeout ?? 30000,
      streaming: config.streaming ?? true,
    };
  }

  /**
   * Initialize the generator by loading DSL reference
   */
  async initialize(): Promise<void> {
    this.dslReference = await dslReferenceManager.getDSLReference();
    log.info("DSL-aware generator initialized", {
      version: this.dslReference.version,
      taskTypes: Object.keys(this.dslReference.taskTypes).length,
    });
  }

  /**
   * Generate a workflow using DSL reference
   */
  async generateWorkflow(
    userRequest: string,
    context?: ConversationState,
    previousSpec?: any
  ): Promise<any> {
    if (!this.dslReference) {
      await this.initialize();
    }

    const llm = new ChatOpenAI({
      temperature: this.config.temperature,
      modelName: "gpt-4-turbo-preview",
      timeout: this.config.timeout,
    });

    // Build comprehensive prompt with DSL reference
    const systemPrompt = this.buildSystemPrompt();
    const userPrompt = this.buildUserPrompt(userRequest, previousSpec);

    try {
      const response = await llm.invoke([systemPrompt, userPrompt]);
      const content = response.content.toString();
      
      // Parse and validate the response
      const workflow = this.parseWorkflowResponse(content);
      const validation = await this.validateWorkflow(workflow);
      
      if (!validation.isValid) {
        log.warn("Generated workflow validation failed", { errors: validation.errors });
        // Attempt to fix common issues
        const fixed = await this.attemptAutoFix(workflow, validation.errors);
        if (fixed) {
          return fixed;
        }
      }

      return workflow;
    } catch (error) {
      log.error("Workflow generation failed", { error });
      throw error;
    }
  }

  /**
   * Stream workflow generation progressively
   */
  async *streamWorkflowGeneration(
    userRequest: string,
    context?: ConversationState,
    previousSpec?: any
  ): AsyncIterableIterator<ProgressiveWorkflowChunk> {
    if (!this.dslReference) {
      await this.initialize();
    }

    const startTime = Date.now();
    const llm = new ChatOpenAI({
      temperature: this.config.temperature,
      modelName: "gpt-4-turbo-preview",
      streaming: true,
    });

    try {
      // Phase 1: Analyze request and determine task types
      const taskAnalysis = await this.analyzeTaskRequirements(userRequest);
      
      yield {
        phase: 'metadata',
        component: 'analysis',
        data: taskAnalysis,
        partialSpec: {},
        progress: 10,
        isValid: true,
        timestamp: Date.now(),
      };

      // Phase 2: Generate workflow metadata
      const metadata = await this.generateMetadata(userRequest, taskAnalysis);
      
      yield {
        phase: 'metadata',
        component: 'metadata',
        data: metadata,
        partialSpec: metadata,
        progress: 20,
        isValid: true,
        timestamp: Date.now(),
      };

      // Phase 3: Generate workflow structure using DSL
      const structure = await this.generateWorkflowStructure(userRequest, taskAnalysis, metadata);
      
      yield {
        phase: 'skeleton',
        component: 'structure',
        data: structure,
        partialSpec: { ...metadata, ...structure },
        progress: 40,
        isValid: true,
        timestamp: Date.now(),
      };

      // Phase 4: Generate tasks based on DSL definitions
      const tasks = await this.generateDSLBasedTasks(userRequest, taskAnalysis);
      
      for (let i = 0; i < tasks.length; i++) {
        const progress = 40 + (i + 1) * (40 / tasks.length);
        yield {
          phase: 'states',
          component: `task_${i + 1}`,
          data: tasks[i],
          partialSpec: { ...metadata, ...structure, tasks: tasks.slice(0, i + 1) },
          progress: Math.min(progress, 80),
          isValid: true,
          timestamp: Date.now(),
        };
      }

      // Phase 5: Generate supporting elements (functions, events, etc.)
      const supportingElements = await this.generateSupportingElements(tasks);
      
      yield {
        phase: 'functions',
        component: 'supporting',
        data: supportingElements,
        partialSpec: { ...metadata, ...structure, tasks, ...supportingElements },
        progress: 90,
        isValid: true,
        timestamp: Date.now(),
      };

      // Phase 6: Final validation and assembly
      const completeWorkflow = {
        ...metadata,
        ...structure,
        tasks,
        ...supportingElements,
      };

      const validation = await this.validateWorkflow(completeWorkflow);
      
      yield {
        phase: 'validation',
        component: 'validation',
        data: validation,
        partialSpec: completeWorkflow,
        progress: 95,
        isValid: validation.isValid,
        timestamp: Date.now(),
      };

      // Final complete workflow
      yield {
        phase: 'complete',
        component: 'complete',
        data: completeWorkflow,
        partialSpec: completeWorkflow,
        progress: 100,
        isValid: validation.isValid,
        timestamp: Date.now(),
      };

      log.info("DSL-based workflow generation completed", {
        duration: Date.now() - startTime,
        taskCount: tasks.length,
      });

    } catch (error) {
      log.error("Streaming workflow generation failed", { error });
      
      yield {
        phase: 'complete',
        component: 'error',
        data: { error: error instanceof Error ? error.message : 'Generation failed' },
        partialSpec: {},
        progress: 0,
        isValid: false,
        timestamp: Date.now(),
      };
    }
  }

  /**
   * Build system prompt with DSL reference
   */
  private buildSystemPrompt(): SystemMessage {
    if (!this.dslReference) {
      throw new Error("DSL reference not loaded");
    }

    const taskTypeDescriptions = Object.entries(this.dslReference.taskTypes)
      .map(([type, def]) => `- ${type}: ${def.description}`)
      .join('\n');

    const prompt = `You are an expert at generating Serverless Workflow 1.0.0 specifications.
You have access to the complete DSL reference with the following task types:

${taskTypeDescriptions}

IMPORTANT RULES:
1. Use ONLY the task types defined in the DSL reference
2. Follow the exact property structure for each task type
3. Include proper error handling using 'try' tasks where appropriate
4. Use 'fork' for parallel operations when tasks are independent
5. Use 'switch' for conditional logic
6. Use 'for' for iterations over collections
7. Always validate data before processing

Generate a complete, valid Serverless Workflow specification in JSON format.
Include all necessary metadata, task definitions, and supporting elements.`;

    return new SystemMessage(prompt);
  }

  /**
   * Build user prompt
   */
  private buildUserPrompt(userRequest: string, previousSpec?: any): HumanMessage {
    if (previousSpec) {
      return new HumanMessage(
        `Refine the existing workflow "${previousSpec.name}" based on this request: "${userRequest}"
        
Current workflow has ${previousSpec.tasks?.length || 0} tasks.
Maintain the existing structure where appropriate, but update based on the new requirements.`
      );
    }

    return new HumanMessage(
      `Create a Serverless Workflow for the following requirement: "${userRequest}"
      
Use appropriate DSL task types to implement this workflow efficiently.
Consider error handling, parallel execution opportunities, and data validation.`
    );
  }

  /**
   * Analyze task requirements from user request
   */
  private async analyzeTaskRequirements(userRequest: string): Promise<any> {
    const analysis = {
      suggestedTaskTypes: [] as string[],
      requiresParallelism: false,
      requiresConditionals: false,
      requiresIteration: false,
      requiresErrorHandling: true,
      requiresExternalCalls: false,
      requiresEventHandling: false,
    };

    const requestLower = userRequest.toLowerCase();

    // Analyze for parallel execution
    if (requestLower.includes('parallel') || requestLower.includes('simultaneously') || 
        requestLower.includes('at the same time')) {
      analysis.requiresParallelism = true;
      analysis.suggestedTaskTypes.push('fork');
    }

    // Analyze for conditionals
    if (requestLower.includes('if') || requestLower.includes('when') || 
        requestLower.includes('condition') || requestLower.includes('based on')) {
      analysis.requiresConditionals = true;
      analysis.suggestedTaskTypes.push('switch');
    }

    // Analyze for iteration
    if (requestLower.includes('for each') || requestLower.includes('iterate') || 
        requestLower.includes('loop') || requestLower.includes('all items')) {
      analysis.requiresIteration = true;
      analysis.suggestedTaskTypes.push('for');
    }

    // Analyze for external calls
    if (requestLower.includes('api') || requestLower.includes('service') || 
        requestLower.includes('fetch') || requestLower.includes('call')) {
      analysis.requiresExternalCalls = true;
      analysis.suggestedTaskTypes.push('call');
    }

    // Analyze for event handling
    if (requestLower.includes('event') || requestLower.includes('trigger') || 
        requestLower.includes('listen') || requestLower.includes('emit')) {
      analysis.requiresEventHandling = true;
      analysis.suggestedTaskTypes.push('listen', 'emit');
    }

    // Always include basic task types
    analysis.suggestedTaskTypes.push('do', 'set', 'try');

    return analysis;
  }

  /**
   * Generate workflow metadata
   */
  private async generateMetadata(userRequest: string, analysis: any): Promise<any> {
    const workflowName = this.extractWorkflowName(userRequest);
    
    return {
      id: `wf-${workflowName.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`,
      name: workflowName,
      version: '1.0.0',
      specVersion: '1.0.0',
      description: `Workflow for: ${userRequest.substring(0, 200)}`,
      annotations: {
        generatedBy: 'dsl-aware-generator',
        dslVersion: this.dslReference?.version,
        generatedAt: new Date().toISOString(),
      },
    };
  }

  /**
   * Generate workflow structure
   */
  private async generateWorkflowStructure(
    userRequest: string, 
    analysis: any, 
    metadata: any
  ): Promise<any> {
    const structure: any = {
      start: 'Initialize',
    };

    // Add timeout configuration
    structure.timeouts = {
      workflow: 'PT30M', // 30 minutes default
      task: 'PT5M', // 5 minutes per task
    };

    // Add retry configuration if external calls are needed
    if (analysis.requiresExternalCalls) {
      structure.retries = [
        {
          name: 'DefaultRetry',
          delay: 'PT2S',
          maxAttempts: 3,
          multiplier: 2,
        },
      ];
    }

    // Add error configuration
    structure.errors = [
      {
        name: 'DefaultError',
        code: '*',
      },
    ];

    return structure;
  }

  /**
   * Generate tasks based on DSL definitions
   */
  private async generateDSLBasedTasks(userRequest: string, analysis: any): Promise<any[]> {
    const tasks: any[] = [];

    // Initialize task
    tasks.push({
      name: 'Initialize',
      type: 'set',
      set: {
        workflowId: '${ .id }',
        startTime: '${ now() }',
        status: 'processing',
      },
      transition: analysis.requiresConditionals ? 'EvaluateConditions' : 'ProcessMain',
    });

    // Add conditional logic if needed
    if (analysis.requiresConditionals) {
      tasks.push({
        name: 'EvaluateConditions',
        type: 'switch',
        switch: [
          {
            when: '${ .priority == "high" }',
            then: { transition: 'HighPriorityProcess' },
          },
          {
            when: '${ .amount > 1000 }',
            then: { transition: 'LargeAmountProcess' },
          },
        ],
        default: { transition: 'ProcessMain' },
      });
    }

    // Add main processing with error handling
    tasks.push({
      name: 'ProcessMain',
      type: 'try',
      try: {
        do: this.buildMainProcessingTasks(analysis),
      },
      catch: {
        errors: ['*'],
        as: 'error',
        do: {
          type: 'set',
          set: {
            errorOccurred: true,
            errorMessage: '${ $error.message }',
          },
        },
      },
      transition: 'Finalize',
    });

    // Add parallel processing if needed
    if (analysis.requiresParallelism) {
      tasks.push({
        name: 'ParallelProcess',
        type: 'fork',
        fork: {
          validateData: {
            type: 'call',
            call: 'http',
            with: {
              method: 'post',
              endpoint: '/api/validate',
            },
          },
          enrichData: {
            type: 'call',
            call: 'http',
            with: {
              method: 'get',
              endpoint: '/api/enrich',
            },
          },
          checkCompliance: {
            type: 'call',
            call: 'http',
            with: {
              method: 'post',
              endpoint: '/api/compliance',
            },
          },
        },
        compete: false,
        transition: 'Finalize',
      });
    }

    // Add iteration if needed
    if (analysis.requiresIteration) {
      tasks.push({
        name: 'ProcessItems',
        type: 'for',
        for: {
          each: 'item',
          in: '${ .items }',
          mode: 'parallel',
        },
        do: {
          type: 'call',
          call: 'http',
          with: {
            method: 'post',
            endpoint: '/api/process-item',
            body: '${ $item }',
          },
        },
        transition: 'Finalize',
      });
    }

    // Finalize task
    tasks.push({
      name: 'Finalize',
      type: 'set',
      set: {
        status: 'completed',
        endTime: '${ now() }',
        duration: '${ .endTime - .startTime }',
      },
      end: true,
    });

    return tasks;
  }

  /**
   * Build main processing tasks based on analysis
   */
  private buildMainProcessingTasks(analysis: any): any {
    const tasks: any[] = [];

    if (analysis.requiresExternalCalls) {
      tasks.push({
        type: 'call',
        call: 'http',
        with: {
          method: 'post',
          endpoint: '/api/process',
          body: '${ .input }',
        },
      });
    }

    tasks.push({
      type: 'set',
      set: {
        processed: true,
        processedAt: '${ now() }',
      },
    });

    if (analysis.requiresEventHandling) {
      tasks.push({
        type: 'emit',
        emit: {
          event: {
            type: 'workflow.processed',
            source: 'workflow-engine',
            data: '${ .result }',
          },
        },
      });
    }

    return tasks.length === 1 ? tasks[0] : { type: 'do', do: tasks };
  }

  /**
   * Generate supporting elements (functions, events, etc.)
   */
  private async generateSupportingElements(tasks: any[]): Promise<any> {
    const elements: any = {};
    const functions: any[] = [];
    const events: any[] = [];

    // Extract function references from tasks
    for (const task of tasks) {
      if (task.type === 'call' && task.call === 'http') {
        const funcName = `func_${task.name || functions.length}`;
        functions.push({
          name: funcName,
          operation: task.with.endpoint,
          type: 'rest',
        });
      }
    }

    // Extract event references from tasks
    for (const task of tasks) {
      if (task.type === 'emit' && task.emit?.event) {
        events.push({
          name: task.emit.event.type,
          type: task.emit.event.type,
          source: task.emit.event.source,
        });
      }
      if (task.type === 'listen' && task.listen?.to) {
        const eventNames = task.listen.to.any || task.listen.to.all || task.listen.to.one || [];
        for (const eventName of eventNames) {
          events.push({
            name: eventName,
            type: eventName,
            kind: 'consumed',
          });
        }
      }
    }

    if (functions.length > 0) {
      elements.functions = functions;
    }

    if (events.length > 0) {
      elements.events = events;
    }

    return elements;
  }

  /**
   * Validate workflow against DSL
   */
  private async validateWorkflow(workflow: any): Promise<any> {
    const errors: any[] = [];
    const warnings: any[] = [];

    // Check required fields
    if (!workflow.id) {
      errors.push({ field: 'id', message: 'Workflow ID is required' });
    }
    if (!workflow.name) {
      errors.push({ field: 'name', message: 'Workflow name is required' });
    }
    if (!workflow.start) {
      errors.push({ field: 'start', message: 'Start task is required' });
    }
    if (!workflow.tasks || workflow.tasks.length === 0) {
      errors.push({ field: 'tasks', message: 'At least one task is required' });
    }

    // Validate task types against DSL
    if (workflow.tasks && this.dslReference) {
      for (const task of workflow.tasks) {
        if (!task.type) {
          errors.push({ field: `task.${task.name}`, message: 'Task type is required' });
          continue;
        }

        const taskDef = this.dslReference.taskTypes[task.type];
        if (!taskDef) {
          errors.push({ 
            field: `task.${task.name}`, 
            message: `Unknown task type: ${task.type}` 
          });
          continue;
        }

        // Validate required properties
        if (taskDef.required) {
          for (const reqProp of taskDef.required) {
            if (!(reqProp in task)) {
              errors.push({ 
                field: `task.${task.name}.${reqProp}`, 
                message: `Required property '${reqProp}' is missing` 
              });
            }
          }
        }
      }
    }

    // Check for unreachable tasks
    const reachableTasks = new Set<string>();
    const findReachableTasks = (taskName: string) => {
      const task = workflow.tasks?.find((t: any) => t.name === taskName);
      if (task && !reachableTasks.has(taskName)) {
        reachableTasks.add(taskName);
        if (task.transition) {
          findReachableTasks(task.transition);
        }
        // Handle switch transitions
        if (task.switch) {
          for (const condition of task.switch) {
            if (condition.then?.transition) {
              findReachableTasks(condition.then.transition);
            }
          }
        }
        if (task.default?.transition) {
          findReachableTasks(task.default.transition);
        }
      }
    };

    if (workflow.start) {
      findReachableTasks(workflow.start);
    }

    if (workflow.tasks) {
      for (const task of workflow.tasks) {
        if (!reachableTasks.has(task.name)) {
          warnings.push({ 
            field: `task.${task.name}`, 
            message: 'Task may be unreachable' 
          });
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Attempt to auto-fix common validation errors
   */
  private async attemptAutoFix(workflow: any, errors: any[]): Promise<any | null> {
    const fixed = { ...workflow };
    let hasChanges = false;

    for (const error of errors) {
      if (error.field === 'id' && !fixed.id) {
        fixed.id = `wf-${Date.now()}`;
        hasChanges = true;
      }
      if (error.field === 'name' && !fixed.name) {
        fixed.name = 'Generated Workflow';
        hasChanges = true;
      }
      if (error.field === 'start' && !fixed.start && fixed.tasks?.length > 0) {
        fixed.start = fixed.tasks[0].name;
        hasChanges = true;
      }
    }

    if (hasChanges) {
      const revalidation = await this.validateWorkflow(fixed);
      if (revalidation.isValid) {
        log.info("Auto-fixed workflow validation errors");
        return fixed;
      }
    }

    return null;
  }

  /**
   * Parse workflow response from LLM
   */
  private parseWorkflowResponse(content: string): any {
    try {
      // Remove markdown code blocks if present
      const cleaned = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      return JSON.parse(cleaned);
    } catch (error) {
      log.error("Failed to parse workflow response", { error, content: content.substring(0, 500) });
      throw new Error("Invalid workflow JSON response");
    }
  }

  /**
   * Extract workflow name from user request
   */
  private extractWorkflowName(userRequest: string): string {
    // Try to extract a meaningful name from the request
    const patterns = [
      /(?:create|build|generate)\s+(?:a\s+)?(\w+(?:\s+\w+)?)\s+workflow/i,
      /workflow\s+for\s+(\w+(?:\s+\w+)?)/i,
      /(\w+(?:\s+\w+)?)\s+(?:process|automation|flow)/i,
    ];

    for (const pattern of patterns) {
      const match = userRequest.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }

    return 'Generated Workflow';
  }

  /**
   * Generate example workflow using DSL
   */
  async generateExampleWorkflow(taskType: string): Promise<any> {
    if (!this.dslReference) {
      await this.initialize();
    }

    const taskDef = this.dslReference?.taskTypes[taskType];
    if (!taskDef || !taskDef.examples || taskDef.examples.length === 0) {
      throw new Error(`No examples available for task type: ${taskType}`);
    }

    const example = taskDef.examples[0];
    return {
      id: `example-${taskType}-${Date.now()}`,
      name: `Example ${taskType} Workflow`,
      version: '1.0.0',
      specVersion: '1.0.0',
      description: taskDef.description,
      start: 'ExampleTask',
      tasks: [
        {
          name: 'ExampleTask',
          type: taskType,
          ...example,
          end: true,
        },
      ],
    };
  }
}