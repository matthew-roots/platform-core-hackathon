/**
 * DSL Reference Manager
 * 
 * Manages loading and caching of Serverless Workflow DSL reference documentation.
 * Designed to support multiple loading strategies with future MCP integration.
 */

import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import log from 'encore.dev/log';

export interface DSLTaskDefinition {
  type: string;
  description: string;
  properties: Record<string, any>;
  required?: string[];
  examples?: any[];
  bestPractices?: string[];
}

export interface DSLReference {
  version: string;
  specification: string;
  taskTypes: Record<string, DSLTaskDefinition>;
  flowControls: Record<string, any>;
  authentication: Record<string, any>;
  errorHandling: Record<string, any>;
  retryPolicies: Record<string, any>;
  timeouts: Record<string, any>;
  expressions: Record<string, any>;
  functions: Record<string, any>;
  events: Record<string, any>;
  metadata: {
    lastUpdated: string;
    source: string;
  };
}

export interface DSLLoader {
  load(): Promise<DSLReference>;
  refresh?(): Promise<void>;
}

/**
 * File-based DSL loader (default implementation)
 */
class FileDSLLoader implements DSLLoader {
  private cacheDuration = 3600000; // 1 hour in milliseconds
  private cache: DSLReference | null = null;
  private cacheTime: number = 0;

  constructor(
    private filePath: string = join(process.cwd(), 'shared', 'dsl', 'serverless-workflow-dsl-reference.json')
  ) {}

  async load(): Promise<DSLReference> {
    const now = Date.now();
    
    // Return cached version if still valid
    if (this.cache && (now - this.cacheTime) < this.cacheDuration) {
      return this.cache;
    }

    try {
      if (!existsSync(this.filePath)) {
        log.warn('DSL reference file not found, using embedded fallback', { path: this.filePath });
        return this.getEmbeddedDSL();
      }

      const content = readFileSync(this.filePath, 'utf-8');
      const dslReference = JSON.parse(content) as DSLReference;
      
      // Validate basic structure
      if (!dslReference.version || !dslReference.taskTypes) {
        throw new Error('Invalid DSL reference structure');
      }

      this.cache = dslReference;
      this.cacheTime = now;
      
      log.info('DSL reference loaded successfully', {
        version: dslReference.version,
        taskTypesCount: Object.keys(dslReference.taskTypes).length,
        source: 'file'
      });

      return dslReference;
    } catch (error) {
      log.error('Failed to load DSL reference from file', { error, path: this.filePath });
      return this.getEmbeddedDSL();
    }
  }

  async refresh(): Promise<void> {
    this.cache = null;
    this.cacheTime = 0;
    await this.load();
  }

  private getEmbeddedDSL(): DSLReference {
    // Minimal embedded DSL for fallback
    return {
      version: '1.0.0',
      specification: 'serverlessworkflow',
      taskTypes: {
        call: {
          type: 'call',
          description: 'Invoke a function or service',
          properties: {
            call: { type: 'string', enum: ['http', 'asyncapi', 'grpc', 'openapi'] },
            with: { type: 'object' },
            functionRef: { type: 'object' }
          },
          required: ['call']
        },
        do: {
          type: 'do',
          description: 'Execute a list of tasks sequentially',
          properties: {
            do: { type: 'array', items: { type: 'object' } }
          },
          required: ['do']
        },
        switch: {
          type: 'switch',
          description: 'Conditional branching',
          properties: {
            switch: { type: 'array', items: { type: 'object' } }
          },
          required: ['switch']
        },
        fork: {
          type: 'fork',
          description: 'Execute tasks in parallel',
          properties: {
            fork: { type: 'object' },
            compete: { type: 'boolean' }
          },
          required: ['fork']
        },
        for: {
          type: 'for',
          description: 'Iterate over a collection',
          properties: {
            for: { type: 'object' },
            each: { type: 'string' },
            in: { type: 'string' },
            do: { type: 'object' }
          },
          required: ['for']
        },
        try: {
          type: 'try',
          description: 'Error handling with try-catch',
          properties: {
            try: { type: 'object' },
            catch: { type: 'object' }
          },
          required: ['try']
        },
        wait: {
          type: 'wait',
          description: 'Pause workflow execution',
          properties: {
            wait: { type: 'string' }
          },
          required: ['wait']
        },
        emit: {
          type: 'emit',
          description: 'Emit an event',
          properties: {
            emit: { type: 'object' }
          },
          required: ['emit']
        },
        listen: {
          type: 'listen',
          description: 'Listen for events',
          properties: {
            listen: { type: 'object' }
          },
          required: ['listen']
        },
        raise: {
          type: 'raise',
          description: 'Raise an error',
          properties: {
            raise: { type: 'object' }
          },
          required: ['raise']
        },
        run: {
          type: 'run',
          description: 'Run a script or container',
          properties: {
            run: { type: 'object' }
          },
          required: ['run']
        },
        set: {
          type: 'set',
          description: 'Set workflow data',
          properties: {
            set: { type: 'object' }
          },
          required: ['set']
        }
      },
      flowControls: {},
      authentication: {},
      errorHandling: {},
      retryPolicies: {},
      timeouts: {},
      expressions: {},
      functions: {},
      events: {},
      metadata: {
        lastUpdated: new Date().toISOString(),
        source: 'embedded'
      }
    };
  }
}

/**
 * MCP-based DSL loader for future integration with Model Context Protocol
 */
class MCPDSLLoader implements DSLLoader {
  private cacheDuration = 1800000; // 30 minutes for MCP data
  private cache: DSLReference | null = null;
  private cacheTime: number = 0;

  constructor(
    private mcpEndpoint: string,
    private mcpConfig: {
      apiKey?: string;
      timeout?: number;
      retries?: number;
      enableFallback?: boolean;
    } = {}
  ) {}

  async load(): Promise<DSLReference> {
    const now = Date.now();
    
    // Return cached version if still valid
    if (this.cache && (now - this.cacheTime) < this.cacheDuration) {
      return this.cache;
    }

    try {
      log.info('Loading DSL reference from MCP endpoint', { 
        endpoint: this.mcpEndpoint,
        timeout: this.mcpConfig.timeout || 30000 
      });

      const dslReference = await this.fetchFromMCP();
      
      // Validate and cache the response
      if (this.validateMCPResponse(dslReference)) {
        this.cache = dslReference;
        this.cacheTime = now;
        
        log.info('DSL reference loaded successfully from MCP', {
          version: dslReference.version,
          taskTypesCount: Object.keys(dslReference.taskTypes).length,
          source: 'mcp'
        });

        return dslReference;
      } else {
        throw new Error('Invalid DSL reference structure from MCP');
      }

    } catch (error) {
      log.error('Failed to load DSL reference from MCP', { 
        error, 
        endpoint: this.mcpEndpoint,
        enableFallback: this.mcpConfig.enableFallback 
      });

      // Fallback to file loader if enabled
      if (this.mcpConfig.enableFallback !== false) {
        log.warn('Falling back to file-based DSL loader');
        const fileLoader = new FileDSLLoader();
        return fileLoader.load();
      }

      throw error;
    }
  }

  async refresh(): Promise<void> {
    this.cache = null;
    this.cacheTime = 0;
    await this.load();
  }

  /**
   * Fetch DSL reference from MCP endpoint
   */
  private async fetchFromMCP(): Promise<DSLReference> {
    const timeout = this.mcpConfig.timeout || 30000;
    const retries = this.mcpConfig.retries || 3;

    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        log.debug(`MCP fetch attempt ${attempt}/${retries}`, { endpoint: this.mcpEndpoint });

        // Simulate MCP protocol call structure
        const response = await this.makeMCPRequest({
          jsonrpc: '2.0',
          id: `dsl-fetch-${Date.now()}`,
          method: 'tools/call',
          params: {
            name: 'get_dsl_reference',
            arguments: {
              version: '1.0.0',
              includeExamples: true,
              includeBestPractices: true,
              format: 'comprehensive'
            }
          }
        }, timeout);

        // Extract DSL reference from MCP response
        const dslReference = this.extractDSLFromMCPResponse(response);
        return dslReference;

      } catch (error) {
        lastError = error as Error;
        log.warn(`MCP fetch attempt ${attempt} failed`, { 
          error: error instanceof Error ? error.message : 'Unknown error',
          attempt,
          retries 
        });

        // Wait before retry (exponential backoff)
        if (attempt < retries) {
          const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }

    throw lastError || new Error('All MCP fetch attempts failed');
  }

  /**
   * Make HTTP request to MCP endpoint
   */
  private async makeMCPRequest(payload: any, timeout: number): Promise<any> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      };

      // Add authentication if provided
      if (this.mcpConfig.apiKey) {
        headers['Authorization'] = `Bearer ${this.mcpConfig.apiKey}`;
      }

      const response = await fetch(this.mcpEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`MCP request failed: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      
      // Check for JSON-RPC error response
      if (data.error) {
        throw new Error(`MCP error: ${data.error.message} (${data.error.code})`);
      }

      return data;

    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Extract DSL reference from MCP JSON-RPC response
   */
  private extractDSLFromMCPResponse(response: any): DSLReference {
    // Handle different MCP response formats
    if (response.result?.content) {
      // Standard MCP tool response format
      const content = response.result.content;
      
      if (Array.isArray(content) && content.length > 0) {
        const firstContent = content[0];
        
        if (firstContent.type === 'text') {
          // Parse JSON from text content
          return JSON.parse(firstContent.text);
        } else if (firstContent.type === 'resource') {
          // Handle resource content
          return JSON.parse(firstContent.resource.text || firstContent.resource.blob);
        }
      } else if (typeof content === 'object') {
        // Direct object content
        return content as DSLReference;
      }
    } else if (response.result && typeof response.result === 'object') {
      // Direct result object
      return response.result as DSLReference;
    }

    throw new Error('Unable to extract DSL reference from MCP response');
  }

  /**
   * Validate MCP response structure
   */
  private validateMCPResponse(dslReference: any): dslReference is DSLReference {
    if (!dslReference || typeof dslReference !== 'object') {
      return false;
    }

    // Check required fields
    const requiredFields = ['version', 'specification', 'taskTypes'];
    for (const field of requiredFields) {
      if (!(field in dslReference)) {
        log.warn(`Missing required field in MCP DSL response: ${field}`);
        return false;
      }
    }

    // Validate task types structure
    if (!dslReference.taskTypes || typeof dslReference.taskTypes !== 'object') {
      log.warn('Invalid taskTypes structure in MCP DSL response');
      return false;
    }

    // Validate at least some basic task types exist
    const basicTaskTypes = ['call', 'set', 'switch'];
    const availableTaskTypes = Object.keys(dslReference.taskTypes);
    const hasBasicTasks = basicTaskTypes.some(type => availableTaskTypes.includes(type));
    
    if (!hasBasicTasks) {
      log.warn('MCP DSL response missing basic task types');
      return false;
    }

    return true;
  }

  /**
   * Get MCP endpoint health status
   */
  async getHealth(): Promise<{
    status: 'healthy' | 'unhealthy' | 'unknown';
    responseTime?: number;
    error?: string;
  }> {
    try {
      const startTime = Date.now();
      
      await this.makeMCPRequest({
        jsonrpc: '2.0',
        id: `health-check-${Date.now()}`,
        method: 'tools/list',
        params: {}
      }, 5000);

      const responseTime = Date.now() - startTime;
      
      return {
        status: 'healthy',
        responseTime,
      };

    } catch (error) {
      return {
        status: 'unhealthy',
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * List available MCP tools for DSL operations
   */
  async listAvailableTools(): Promise<string[]> {
    try {
      const response = await this.makeMCPRequest({
        jsonrpc: '2.0',
        id: `list-tools-${Date.now()}`,
        method: 'tools/list',
        params: {}
      }, 10000);

      if (response.result?.tools) {
        return response.result.tools
          .filter((tool: any) => tool.name?.includes('dsl') || tool.name?.includes('workflow'))
          .map((tool: any) => tool.name);
      }

      return [];

    } catch (error) {
      log.warn('Failed to list MCP tools', { error });
      return [];
    }
  }
}

/**
 * DSL Reference Manager singleton
 */
export class DSLReferenceManager {
  private static instance: DSLReferenceManager;
  private loader: DSLLoader;
  private dslReference: DSLReference | null = null;

  private constructor() {
    // Initialize with file loader by default
    this.loader = new FileDSLLoader();
  }

  static getInstance(): DSLReferenceManager {
    if (!DSLReferenceManager.instance) {
      DSLReferenceManager.instance = new DSLReferenceManager();
    }
    return DSLReferenceManager.instance;
  }

  /**
   * Set a custom loader (for testing or different environments)
   */
  setLoader(loader: DSLLoader): void {
    this.loader = loader;
    this.dslReference = null; // Clear cache when loader changes
  }

  /**
   * Get the DSL reference
   */
  async getDSLReference(): Promise<DSLReference> {
    if (!this.dslReference) {
      this.dslReference = await this.loader.load();
    }
    return this.dslReference;
  }

  /**
   * Get specific task type definition
   */
  async getTaskDefinition(taskType: string): Promise<DSLTaskDefinition | undefined> {
    const dsl = await this.getDSLReference();
    return dsl.taskTypes[taskType.toLowerCase()];
  }

  /**
   * Get all supported task types
   */
  async getSupportedTaskTypes(): Promise<string[]> {
    const dsl = await this.getDSLReference();
    return Object.keys(dsl.taskTypes);
  }

  /**
   * Validate if a task type is supported
   */
  async isTaskTypeSupported(taskType: string): Promise<boolean> {
    const dsl = await this.getDSLReference();
    return taskType.toLowerCase() in dsl.taskTypes;
  }

  /**
   * Get task type examples
   */
  async getTaskExamples(taskType: string): Promise<any[] | undefined> {
    const taskDef = await this.getTaskDefinition(taskType);
    return taskDef?.examples;
  }

  /**
   * Get best practices for a task type
   */
  async getTaskBestPractices(taskType: string): Promise<string[] | undefined> {
    const taskDef = await this.getTaskDefinition(taskType);
    return taskDef?.bestPractices;
  }

  /**
   * Refresh the DSL reference (re-load from source)
   */
  async refresh(): Promise<void> {
    this.dslReference = null;
    if (this.loader.refresh) {
      await this.loader.refresh();
    }
    await this.getDSLReference();
  }

  /**
   * Configure MCP loader with advanced options
   */
  useMCPLoader(endpoint: string, config?: {
    apiKey?: string;
    timeout?: number;
    retries?: number;
    enableFallback?: boolean;
  }): void {
    this.loader = new MCPDSLLoader(endpoint, config);
    this.dslReference = null;
  }

  /**
   * Check MCP health status (if using MCP loader)
   */
  async checkMCPHealth(): Promise<{
    status: 'healthy' | 'unhealthy' | 'unknown' | 'not-configured';
    responseTime?: number;
    error?: string;
  }> {
    if (this.loader instanceof MCPDSLLoader) {
      return await this.loader.getHealth();
    }
    return { status: 'not-configured' };
  }

  /**
   * List available MCP tools (if using MCP loader)
   */
  async listMCPTools(): Promise<string[]> {
    if (this.loader instanceof MCPDSLLoader) {
      return await this.loader.listAvailableTools();
    }
    return [];
  }

  /**
   * Get comprehensive DSL information including metadata about source
   */
  async getDSLInfo(): Promise<{
    reference: DSLReference;
    source: 'file' | 'mcp' | 'embedded';
    health?: any;
    availableTools?: string[];
  }> {
    const reference = await this.getDSLReference();
    const source = this.loader instanceof MCPDSLLoader ? 'mcp' : 'file';
    
    const info: any = { reference, source };
    
    if (source === 'mcp') {
      info.health = await this.checkMCPHealth();
      info.availableTools = await this.listMCPTools();
    }
    
    return info;
  }

  /**
   * Validate and update DSL reference from new source
   */
  async updateDSLReference(newReference: DSLReference): Promise<boolean> {
    try {
      // Validate the new reference
      if (!newReference.version || !newReference.taskTypes) {
        throw new Error('Invalid DSL reference structure');
      }

      // Backup current reference
      const backup = this.dslReference;
      
      // Set new reference
      this.dslReference = newReference;
      
      // Test the new reference by trying to get task definitions
      await this.getSupportedTaskTypes();
      
      log.info('DSL reference updated successfully', {
        version: newReference.version,
        taskTypesCount: Object.keys(newReference.taskTypes).length,
      });
      
      return true;
      
    } catch (error) {
      // Restore backup on failure
      if (this.dslReference !== null) {
        this.dslReference = backup;
      }
      
      log.error('Failed to update DSL reference', { error });
      return false;
    }
  }
}

// Export singleton instance
export const dslReferenceManager = DSLReferenceManager.getInstance();