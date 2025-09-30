/**
 * Validation Agent
 * 
 * Specialized agent for validating workflow specifications against
 * Serverless Workflow 1.0.0 standard, semantic correctness, and security best practices
 */

import { RunnableConfig } from "@langchain/core/runnables";
import { BaseMessage, HumanMessage, AIMessage, SystemMessage } from "@langchain/core/messages";
import { ChatOpenAI, AzureChatOpenAI } from "@langchain/openai";
import { ChatAnthropic } from "@langchain/anthropic";
import log from "encore.dev/log";
import { EnhancedState as ConversationState } from "../state/enhanced-state";
import { getLLMConfig } from "../../config/llm.config";
import { traceable } from "langsmith/traceable";

/**
 * Validation severity levels
 */
export type ValidationSeverity = "error" | "warning" | "info";

/**
 * Validation issue
 */
export interface ValidationIssue {
  severity: ValidationSeverity;
  code: string;
  message: string;
  location?: string; // Path in the workflow spec
  suggestion?: string;
  documentation?: string;
}

/**
 * Validation category results
 */
export interface ValidationCategory {
  category: string;
  passed: boolean;
  issues: ValidationIssue[];
  score: number; // 0-100
}

/**
 * Complete validation result
 */
export interface ValidationResult {
  isValid: boolean;
  overallScore: number; // 0-100
  categories: ValidationCategory[];
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  info: ValidationIssue[];
  securityRisks: string[];
  performanceIssues: string[];
  bestPracticeViolations: string[];
}

/**
 * Get configured LLM instance for validation
 */
function getValidationLLM(): ChatOpenAI | ChatAnthropic {
  const config = getLLMConfig();
  
  if (config.openai.apiKey) {
    const llmConfig: any = {
      model: config.openai.deploymentName || config.openai.model,
      temperature: 0.1, // Very low for consistent validation
      maxTokens: 2500,
      streaming: true,
      timeout: config.openai.timeout,
    };

    if (config.openai.apiType === 'azure' && config.openai.endpoint) {
      const instanceName = config.openai.endpoint
        .replace('https://', '')
        .replace('.openai.azure.com/', '')
        .replace('.openai.azure.com', '');
      
      return new AzureChatOpenAI({
        azureOpenAIApiKey: config.openai.apiKey,
        azureOpenAIApiInstanceName: instanceName,
        azureOpenAIApiDeploymentName: config.openai.deploymentName,
        azureOpenAIApiVersion: config.openai.apiVersion,
        ...llmConfig,
      });
    } else {
      return new ChatOpenAI({
        openAIApiKey: config.openai.apiKey,
        ...llmConfig,
      });
    }
  } else if (config.anthropic.apiKey) {
    return new ChatAnthropic({
      model: config.anthropic.model,
      anthropicApiKey: config.anthropic.apiKey,
      temperature: 0.1,
      maxTokens: 2500,
      timeout: config.anthropic.timeout,
    });
  } else {
    throw new Error("No LLM API keys configured");
  }
}

/**
 * Validation Agent class
 */
export class ValidationAgent {
  private llm: ChatOpenAI | ChatAnthropic;
  
  constructor() {
    this.llm = getValidationLLM();
  }
  
  /**
   * Process validation node
   */
  async processValidation(
    state: ConversationState,
    config?: RunnableConfig
  ): Promise<Partial<ConversationState>> {
    const startTime = Date.now();
    
    log.info("✔️ Validation Agent: Validating workflow specification", {
      sessionId: state.metadata.sessionId,
      currentVersion: state.currentWorkflowVersion,
    });
    
    try {
      // Get the current workflow specification
      const specification = this.getCurrentSpecification(state);
      if (!specification) {
        throw new Error("No workflow specification available for validation");
      }
      
      // Run parallel validation checks
      const [syntaxResult, semanticResult, securityResult, performanceResult] = await Promise.all([
        this.validateSyntax(specification),
        this.validateSemantics(specification),
        this.validateSecurity(specification),
        this.validatePerformance(specification),
      ]);
      
      // Combine validation results
      const validationResult = this.combineValidationResults([
        syntaxResult,
        semanticResult,
        securityResult,
        performanceResult,
      ]);
      
      // Determine if workflow is ready for deployment
      const readyToDeploy = validationResult.isValid && 
                           validationResult.errors.length === 0 &&
                           validationResult.securityRisks.length === 0;
      
      // Update state
      const updates: Partial<ConversationState> = {
        readyToDeploy,
        activeAgents: [...(state.activeAgents || []), "validation"],
        agentResults: {
          ...state.agentResults,
          validation: {
            result: validationResult,
            timestamp: new Date().toISOString(),
            processingTime: Date.now() - startTime,
          },
        },
        progress: {
          completionPercentage: Math.min(95, state.progress.completionPercentage + 10),
          currentPhase: "validation",
          remainingTasks: readyToDeploy ? 1 : 2, // Deploy or fix issues
        },
      };
      
      // Generate response message
      const responseMessage = this.generateValidationResponse(validationResult, readyToDeploy);
      updates.messages = [...state.messages, new AIMessage(responseMessage)];
      
      // If validation failed, add recommendations
      if (!readyToDeploy) {
        const recommendations = this.generateRecommendations(validationResult);
        updates.recommendations = [...(state.recommendations || []), ...recommendations];
      }
      
      return updates;
    } catch (error) {
      log.error("Validation Agent error", { error });
      
      return {
        errorCount: state.errorCount + 1,
        lastError: error instanceof Error ? error.message : String(error),
        messages: [...state.messages, new AIMessage(`❌ Validation failed: ${error instanceof Error ? error.message : String(error)}`)],
      };
    }
  }
  
  /**
   * Validate workflow syntax
   */
  private async validateSyntax(specification: Record<string, any>): Promise<ValidationCategory> {
    const issues: ValidationIssue[] = [];
    
    // Required fields
    if (!specification.id) {
      issues.push({
        severity: "error",
        code: "SYNTAX001",
        message: "Missing required field: id",
        location: "root.id",
        suggestion: "Add a unique identifier for the workflow",
      });
    }
    
    if (!specification.name) {
      issues.push({
        severity: "error",
        code: "SYNTAX002",
        message: "Missing required field: name",
        location: "root.name",
        suggestion: "Add a descriptive name for the workflow",
      });
    }
    
    if (!specification.version) {
      issues.push({
        severity: "error",
        code: "SYNTAX003",
        message: "Missing required field: version",
        location: "root.version",
        suggestion: "Add version following semantic versioning (e.g., 1.0.0)",
      });
    }
    
    if (!specification.specVersion) {
      issues.push({
        severity: "warning",
        code: "SYNTAX004",
        message: "Missing specVersion field",
        location: "root.specVersion",
        suggestion: "Add specVersion: '1.0' for Serverless Workflow 1.0.0",
      });
    }
    
    // States validation
    if (!specification.states || !Array.isArray(specification.states)) {
      issues.push({
        severity: "error",
        code: "SYNTAX005",
        message: "Workflow must have a states array",
        location: "root.states",
        suggestion: "Add at least one state to the workflow",
      });
    } else if (specification.states.length === 0) {
      issues.push({
        severity: "error",
        code: "SYNTAX006",
        message: "Workflow states array is empty",
        location: "root.states",
        suggestion: "Add at least one state to the workflow",
      });
    } else {
      // Validate each state
      specification.states.forEach((state: any, index: number) => {
        if (!state.name) {
          issues.push({
            severity: "error",
            code: "SYNTAX007",
            message: `State at index ${index} missing name`,
            location: `root.states[${index}].name`,
            suggestion: "Add a unique name for this state",
          });
        }
        
        if (!state.type) {
          issues.push({
            severity: "error",
            code: "SYNTAX008",
            message: `State "${state.name || index}" missing type`,
            location: `root.states[${index}].type`,
            suggestion: "Specify state type (operation, switch, foreach, parallel, etc.)",
          });
        }
        
        const validTypes = ["operation", "switch", "foreach", "parallel", "inject", "callback", "event", "sleep"];
        if (state.type && !validTypes.includes(state.type)) {
          issues.push({
            severity: "error",
            code: "SYNTAX009",
            message: `State "${state.name}" has invalid type: ${state.type}`,
            location: `root.states[${index}].type`,
            suggestion: `Use one of: ${validTypes.join(", ")}`,
          });
        }
      });
    }
    
    // Start state validation
    if (specification.start) {
      const startState = specification.states?.find((s: any) => s.name === specification.start);
      if (!startState) {
        issues.push({
          severity: "error",
          code: "SYNTAX010",
          message: `Start state "${specification.start}" not found`,
          location: "root.start",
          suggestion: "Ensure start state name matches an existing state",
        });
      }
    }
    
    const score = Math.max(0, 100 - (issues.filter(i => i.severity === "error").length * 20));
    
    return {
      category: "Syntax",
      passed: issues.filter(i => i.severity === "error").length === 0,
      issues,
      score,
    };
  }
  
  /**
   * Validate workflow semantics
   */
  private async validateSemantics(specification: Record<string, any>): Promise<ValidationCategory> {
    const systemPrompt = new SystemMessage(`You are an expert at validating Serverless Workflow semantic correctness.

Analyze the workflow for semantic issues such as:
1. Unreachable states
2. Infinite loops
3. Missing transitions
4. Undefined function references
5. Invalid expressions
6. Logical inconsistencies

Workflow specification:
${JSON.stringify(specification, null, 2)}

Respond with a JSON object:
{
  "issues": [
    {
      "severity": "error|warning|info",
      "code": "SEMANTIC###",
      "message": "description of the issue",
      "location": "path in spec",
      "suggestion": "how to fix it"
    }
  ],
  "unreachableStates": ["list of unreachable state names"],
  "infiniteLoopRisks": ["list of potential infinite loops"],
  "missingTransitions": ["list of states with missing transitions"]
}`);
    
    const response = await this.llm.invoke([systemPrompt]);
    
    let issues: ValidationIssue[] = [];
    
    try {
      const content = response.content.toString();
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const result = JSON.parse(jsonMatch[0]);
        issues = result.issues || [];
        
        // Add specific semantic issues
        if (result.unreachableStates?.length > 0) {
          issues.push({
            severity: "error",
            code: "SEMANTIC001",
            message: `Unreachable states detected: ${result.unreachableStates.join(", ")}`,
            location: "root.states",
            suggestion: "Ensure all states are reachable from the start state",
          });
        }
        
        if (result.infiniteLoopRisks?.length > 0) {
          issues.push({
            severity: "warning",
            code: "SEMANTIC002",
            message: `Potential infinite loops: ${result.infiniteLoopRisks.join(", ")}`,
            location: "root.states",
            suggestion: "Add exit conditions or loop limits",
          });
        }
      }
    } catch (error) {
      log.warn("Failed to parse semantic validation, using defaults", { error });
    }
    
    const score = Math.max(0, 100 - (issues.filter(i => i.severity === "error").length * 15));
    
    return {
      category: "Semantics",
      passed: issues.filter(i => i.severity === "error").length === 0,
      issues,
      score,
    };
  }
  
  /**
   * Validate workflow security
   */
  private async validateSecurity(specification: Record<string, any>): Promise<ValidationCategory> {
    const issues: ValidationIssue[] = [];
    const securityRisks: string[] = [];
    
    // Check for exposed credentials
    const specString = JSON.stringify(specification);
    const credentialPatterns = [
      /api[_-]?key/i,
      /secret/i,
      /password/i,
      /token/i,
      /credential/i,
    ];
    
    credentialPatterns.forEach(pattern => {
      if (pattern.test(specString)) {
        issues.push({
          severity: "error",
          code: "SECURITY001",
          message: "Potential exposed credentials detected",
          location: "various",
          suggestion: "Use environment variables or secure credential storage",
        });
        securityRisks.push("Exposed credentials");
      }
    });
    
    // Check for unsafe HTTP operations
    if (specification.functions) {
      specification.functions.forEach((func: any, index: number) => {
        if (func.operation && func.operation.startsWith("http://")) {
          issues.push({
            severity: "warning",
            code: "SECURITY002",
            message: `Function "${func.name}" uses insecure HTTP`,
            location: `root.functions[${index}].operation`,
            suggestion: "Use HTTPS for all external communications",
          });
          securityRisks.push("Insecure HTTP communication");
        }
      });
    }
    
    // Check for missing authentication
    const hasAuth = specString.includes("auth") || specString.includes("authorization");
    if (!hasAuth && specification.functions?.some((f: any) => f.operation?.includes("http"))) {
      issues.push({
        severity: "warning",
        code: "SECURITY003",
        message: "No authentication mechanism detected for HTTP operations",
        location: "root.functions",
        suggestion: "Add authentication headers or OAuth configuration",
      });
    }
    
    // Check for input validation
    const hasValidation = specification.states?.some((s: any) => 
      s.name?.toLowerCase().includes("validat") || 
      s.actions?.some((a: any) => a.functionRef?.includes("validat"))
    );
    
    if (!hasValidation) {
      issues.push({
        severity: "info",
        code: "SECURITY004",
        message: "No explicit input validation detected",
        location: "root.states",
        suggestion: "Add input validation states to prevent injection attacks",
      });
    }
    
    const score = Math.max(0, 100 - (issues.filter(i => i.severity === "error").length * 25));
    
    return {
      category: "Security",
      passed: securityRisks.length === 0,
      issues,
      score,
    };
  }
  
  /**
   * Validate workflow performance
   */
  private async validatePerformance(specification: Record<string, any>): Promise<ValidationCategory> {
    const issues: ValidationIssue[] = [];
    
    // Check for inefficient patterns
    if (specification.states) {
      // Check for sequential operations that could be parallel
      const sequentialOps = specification.states.filter((s: any) => 
        s.type === "operation" && s.actionMode === "sequential" && s.actions?.length > 3
      );
      
      if (sequentialOps.length > 0) {
        issues.push({
          severity: "info",
          code: "PERF001",
          message: `${sequentialOps.length} state(s) with multiple sequential operations`,
          location: "root.states",
          suggestion: "Consider using parallel execution where operations are independent",
        });
      }
      
      // Check for foreach without batching
      const foreachStates = specification.states.filter((s: any) => s.type === "foreach");
      foreachStates.forEach((state: any, index: number) => {
        if (!state.batchSize) {
          issues.push({
            severity: "warning",
            code: "PERF002",
            message: `Foreach state "${state.name}" without batch size limit`,
            location: `root.states[${index}]`,
            suggestion: "Add batchSize to prevent memory issues with large datasets",
          });
        }
      });
      
      // Check for missing timeouts
      const operationStates = specification.states.filter((s: any) => s.type === "operation");
      operationStates.forEach((state: any, index: number) => {
        if (!state.timeouts) {
          issues.push({
            severity: "info",
            code: "PERF003",
            message: `Operation state "${state.name}" without timeout configuration`,
            location: `root.states[${index}]`,
            suggestion: "Add timeout configuration to prevent hanging operations",
          });
        }
      });
    }
    
    // Check for missing retry configuration
    if (!specification.retries) {
      issues.push({
        severity: "info",
        code: "PERF004",
        message: "No global retry policy defined",
        location: "root.retries",
        suggestion: "Add retry policies for transient failure handling",
      });
    }
    
    const score = Math.max(0, 100 - (issues.filter(i => i.severity === "warning").length * 10));
    
    return {
      category: "Performance",
      passed: true, // Performance issues don't block deployment
      issues,
      score,
    };
  }
  
  /**
   * Combine validation results from all categories
   */
  private combineValidationResults(categories: ValidationCategory[]): ValidationResult {
    const allIssues = categories.flatMap(c => c.issues);
    
    const errors = allIssues.filter(i => i.severity === "error");
    const warnings = allIssues.filter(i => i.severity === "warning");
    const info = allIssues.filter(i => i.severity === "info");
    
    const securityCategory = categories.find(c => c.category === "Security");
    const securityRisks = securityCategory?.issues
      .filter(i => i.severity === "error" || i.severity === "warning")
      .map(i => i.message) || [];
    
    const performanceCategory = categories.find(c => c.category === "Performance");
    const performanceIssues = performanceCategory?.issues
      .filter(i => i.severity === "warning")
      .map(i => i.message) || [];
    
    const bestPracticeViolations = info.map(i => i.message);
    
    const overallScore = categories.reduce((sum, c) => sum + c.score, 0) / categories.length;
    const isValid = categories.every(c => c.passed) && errors.length === 0;
    
    return {
      isValid,
      overallScore,
      categories,
      errors,
      warnings,
      info,
      securityRisks,
      performanceIssues,
      bestPracticeViolations,
    };
  }
  
  /**
   * Generate recommendations based on validation results
   */
  private generateRecommendations(validationResult: ValidationResult): Array<Record<string, any>> {
    const recommendations: Array<Record<string, any>> = [];
    
    // Add recommendations for each error
    validationResult.errors.forEach(error => {
      recommendations.push({
        type: "fix",
        priority: "high",
        issue: error.message,
        suggestion: error.suggestion || "Review and fix this issue",
        location: error.location,
      });
    });
    
    // Add recommendations for security risks
    validationResult.securityRisks.forEach(risk => {
      recommendations.push({
        type: "security",
        priority: "high",
        issue: risk,
        suggestion: "Implement security best practices",
      });
    });
    
    // Add recommendations for performance issues
    validationResult.performanceIssues.forEach(issue => {
      recommendations.push({
        type: "performance",
        priority: "medium",
        issue: issue,
        suggestion: "Optimize for better performance",
      });
    });
    
    return recommendations;
  }
  
  /**
   * Generate validation response message
   */
  private generateValidationResponse(result: ValidationResult, readyToDeploy: boolean): string {
    let response = "";
    
    if (readyToDeploy) {
      response = "✅ **Workflow Validation Successful**\n\n";
      response += `🎯 **Overall Score: ${result.overallScore.toFixed(1)}/100**\n\n`;
      response += "Your workflow has passed all validation checks and is ready for deployment!\n\n";
    } else {
      response = "⚠️ **Workflow Validation Completed with Issues**\n\n";
      response += `📊 **Overall Score: ${result.overallScore.toFixed(1)}/100**\n\n`;
    }
    
    // Category results
    response += "**Validation Categories:**\n";
    result.categories.forEach(category => {
      const emoji = category.passed ? "✅" : "❌";
      response += `${emoji} ${category.category}: ${category.score}/100\n`;
    });
    response += "\n";
    
    // Errors
    if (result.errors.length > 0) {
      response += `❌ **Errors (${result.errors.length}):**\n`;
      result.errors.slice(0, 5).forEach(error => {
        response += `• ${error.message}\n`;
        if (error.suggestion) {
          response += `  💡 ${error.suggestion}\n`;
        }
      });
      if (result.errors.length > 5) {
        response += `• ... and ${result.errors.length - 5} more\n`;
      }
      response += "\n";
    }
    
    // Warnings
    if (result.warnings.length > 0) {
      response += `⚠️ **Warnings (${result.warnings.length}):**\n`;
      result.warnings.slice(0, 3).forEach(warning => {
        response += `• ${warning.message}\n`;
      });
      if (result.warnings.length > 3) {
        response += `• ... and ${result.warnings.length - 3} more\n`;
      }
      response += "\n";
    }
    
    // Security risks
    if (result.securityRisks.length > 0) {
      response += `🔒 **Security Risks:**\n`;
      result.securityRisks.forEach(risk => {
        response += `• ${risk}\n`;
      });
      response += "\n";
    }
    
    // Next steps
    response += "**Next Steps:**\n";
    if (readyToDeploy) {
      response += "• Deploy the workflow to your target environment\n";
      response += "• Set up monitoring and alerting\n";
      response += "• Test with production-like data\n";
    } else {
      response += "• Fix all error-level issues\n";
      response += "• Review and address security warnings\n";
      response += "• Consider performance optimizations\n";
      response += "• Re-validate after making changes\n";
    }
    
    return response;
  }
  
  /**
   * Get current workflow specification
   */
  private getCurrentSpecification(state: ConversationState): Record<string, any> | null {
    if (!state.workflowManagement?.drafts || state.workflowManagement.drafts.length === 0) {
      return null;
    }
    
    const latestDraft = state.workflowManagement.drafts[state.workflowManagement.drafts.length - 1];
    return latestDraft.specification;
  }
}

/**
 * Validation Agent Node for LangGraph integration
 * 
 * This function wraps the ValidationAgent class for use as a LangGraph node
 */
export const validationAgentNode = traceable(async function validationAgentNode(
  state: ConversationState,
  config?: RunnableConfig
): Promise<Partial<ConversationState>> {
  const agent = new ValidationAgent();
  return agent.processValidation(state, config);
}, {
  name: "validation_agent_node",
  run_type: "agent",
  tags: ["validation", "workflow"],
})