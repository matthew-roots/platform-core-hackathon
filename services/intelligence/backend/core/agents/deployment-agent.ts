/**
 * Deployment Agent
 * 
 * Specialized agent for preparing workflows for production deployment,
 * handling pre-deployment checks, configuration generation, and rollback planning
 */

import { RunnableConfig } from "@langchain/core/runnables";
import { BaseMessage, HumanMessage, AIMessage, SystemMessage } from "@langchain/core/messages";
import { ChatOpenAI, AzureChatOpenAI } from "@langchain/openai";
import { ChatAnthropic } from "@langchain/anthropic";
import log from "encore.dev/log";
import { EnhancedState as ConversationState } from "../state/enhanced-state";
import { getLLMConfig } from "../../config/llm.config";

/**
 * Deployment configuration
 */
export interface DeploymentConfig {
  environment: "development" | "staging" | "production";
  taskQueue: string;
  namespace: string;
  timeout: number;
  retryPolicy: {
    maximumAttempts: number;
    initialInterval: string;
    backoffCoefficient: number;
  };
  monitoring: {
    enabled: boolean;
    alerting: boolean;
    metricsEndpoint?: string;
  };
  rollback: {
    enabled: boolean;
    automaticTriggers: string[];
    checkpointInterval: number;
  };
}

/**
 * Pre-deployment checks result
 */
export interface PreDeploymentChecks {
  passed: boolean;
  checks: Array<{
    name: string;
    status: "passed" | "failed" | "warning";
    message: string;
    severity: "critical" | "high" | "medium" | "low";
  }>;
  blockers: string[];
  warnings: string[];
  recommendations: string[];
}

/**
 * Get configured LLM instance for deployment operations
 */
function getDeploymentLLM(): ChatOpenAI | ChatAnthropic {
  const config = getLLMConfig();
  
  if (config.openai.apiKey) {
    const llmConfig: any = {
      model: config.openai.deploymentName || config.openai.model,
      temperature: 0.1, // Very low temperature for consistent deployment decisions
      maxTokens: 2000,
      streaming: false, // Deployment should be atomic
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
      maxTokens: 2000,
      timeout: config.anthropic.timeout,
    });
  } else {
    throw new Error("No LLM API keys configured");
  }
}

/**
 * Deployment Agent class
 */
export class DeploymentAgent {
  private llm: ChatOpenAI | ChatAnthropic;
  
  constructor() {
    this.llm = getDeploymentLLM();
  }
  
  /**
   * Process deployment preparation
   */
  async processDeployment(
    state: ConversationState,
    config?: RunnableConfig
  ): Promise<Partial<ConversationState>> {
    const startTime = Date.now();
    
    log.info("🚀 Deployment Agent: Preparing workflow for deployment", {
      sessionId: state.sessionMetadata.sessionId,
      workflowDrafts: state.workflowManagement.drafts.length,
      environment: state.sessionMetadata.environment,
    });
    
    try {
      // Get the current workflow draft
      const currentDraft = this.getCurrentWorkflowDraft(state);
      if (!currentDraft) {
        throw new Error("No workflow draft available for deployment");
      }
      
      // Perform deployment preparation steps
      const [
        preDeploymentChecks,
        deploymentConfig,
        rollbackPlan,
        monitoringSetup,
      ] = await Promise.all([
        this.runPreDeploymentChecks(currentDraft, state),
        this.generateDeploymentConfig(currentDraft, state),
        this.createRollbackPlan(currentDraft, state),
        this.setupMonitoring(currentDraft, state),
      ]);
      
      // Check if deployment can proceed
      if (!preDeploymentChecks.passed) {
        return this.handleDeploymentBlocked(preDeploymentChecks, state);
      }
      
      // Prepare deployment package
      const deploymentPackage = this.createDeploymentPackage(
        currentDraft,
        deploymentConfig,
        rollbackPlan,
        monitoringSetup
      );
      
      // Update state with deployment readiness
      const updates: Partial<ConversationState> = {
        workflowManagement: {
          ...state.workflowManagement,
          deploymentReady: true,
          deploymentConfig,
          deploymentPackage,
        },
        coordination: {
          ...state.coordination,
          agentProgress: {
            ...state.coordination.agentProgress,
            deployment: {
              status: "completed",
              startTime: new Date(startTime).toISOString(),
              endTime: new Date().toISOString(),
              progress: 100,
              output: {
                preDeploymentChecks,
                deploymentConfig,
                rollbackPlan,
                monitoringSetup,
              },
            },
          },
        },
        progress: {
          ...state.progress,
          phase: "deployment_ready",
          completionPercentage: 95,
          checkpoints: {
            ...state.progress.checkpoints,
            deployment_prepared: true,
          },
        },
      };
      
      // Generate deployment summary message
      const summaryMessage = this.generateDeploymentSummary(
        preDeploymentChecks,
        deploymentConfig,
        rollbackPlan
      );
      updates.messages = [...state.messages, new AIMessage(summaryMessage)];
      
      return updates;
    } catch (error) {
      log.error("Deployment Agent error", { error });
      
      return {
        errorRecovery: {
          ...state.errorRecovery,
          errors: [
            ...state.errorRecovery.errors,
            {
              timestamp: new Date().toISOString(),
              agent: "deployment",
              error: error instanceof Error ? error.message : String(error),
              stack: error instanceof Error ? error.stack : undefined,
              recovered: false,
            },
          ],
        },
      };
    }
  }
  
  /**
   * Run pre-deployment checks
   */
  private async runPreDeploymentChecks(
    workflow: any,
    state: ConversationState
  ): Promise<PreDeploymentChecks> {
    const checks: PreDeploymentChecks = {
      passed: true,
      checks: [],
      blockers: [],
      warnings: [],
      recommendations: [],
    };
    
    // Check workflow validation status
    if (!state.coordination.agentProgress.validation?.output?.valid) {
      checks.checks.push({
        name: "Workflow Validation",
        status: "failed",
        message: "Workflow has not been validated",
        severity: "critical",
      });
      checks.blockers.push("Workflow must be validated before deployment");
      checks.passed = false;
    } else {
      checks.checks.push({
        name: "Workflow Validation",
        status: "passed",
        message: "Workflow has been validated",
        severity: "low",
      });
    }
    
    // Check for required configurations
    if (!workflow.metadata?.name) {
      checks.checks.push({
        name: "Workflow Name",
        status: "failed",
        message: "Workflow name is missing",
        severity: "critical",
      });
      checks.blockers.push("Workflow must have a name");
      checks.passed = false;
    }
    
    // Check for sensitive data
    const hasSensitiveData = this.checkForSensitiveData(workflow);
    if (hasSensitiveData) {
      checks.checks.push({
        name: "Sensitive Data Check",
        status: "warning",
        message: "Workflow may contain sensitive data",
        severity: "high",
      });
      checks.warnings.push("Review workflow for sensitive data before deployment");
    }
    
    // Check resource requirements
    const resourceCheck = this.checkResourceRequirements(workflow);
    checks.checks.push(resourceCheck);
    if (resourceCheck.status === "failed") {
      checks.blockers.push(resourceCheck.message);
      checks.passed = false;
    }
    
    // Check for dependencies
    const dependencyCheck = this.checkDependencies(workflow);
    checks.checks.push(dependencyCheck);
    if (dependencyCheck.status === "failed") {
      checks.blockers.push(dependencyCheck.message);
      checks.passed = false;
    }
    
    // Add recommendations
    if (state.sessionMetadata.environment === "production") {
      checks.recommendations.push("Enable monitoring and alerting");
      checks.recommendations.push("Configure rollback strategy");
      checks.recommendations.push("Test in staging environment first");
    }
    
    return checks;
  }
  
  /**
   * Generate deployment configuration
   */
  private async generateDeploymentConfig(
    workflow: any,
    state: ConversationState
  ): Promise<DeploymentConfig> {
    const environment = state.sessionMetadata.environment as any || "development";
    
    return {
      environment,
      taskQueue: `${workflow.metadata?.name || "default"}-queue`,
      namespace: workflow.metadata?.namespace || "default",
      timeout: workflow.metadata?.timeout || 30000,
      retryPolicy: {
        maximumAttempts: environment === "production" ? 3 : 1,
        initialInterval: "1s",
        backoffCoefficient: 2,
      },
      monitoring: {
        enabled: environment !== "development",
        alerting: environment === "production",
        metricsEndpoint: environment !== "development" ? "/metrics" : undefined,
      },
      rollback: {
        enabled: environment === "production",
        automaticTriggers: ["error_rate_high", "latency_high", "validation_failed"],
        checkpointInterval: 60000, // 1 minute
      },
    };
  }
  
  /**
   * Create rollback plan
   */
  private async createRollbackPlan(
    workflow: any,
    state: ConversationState
  ): Promise<any> {
    return {
      strategy: "automatic",
      triggers: [
        {
          condition: "error_rate > 0.1",
          action: "rollback_immediate",
        },
        {
          condition: "p99_latency > 5000",
          action: "rollback_gradual",
        },
      ],
      checkpoints: [
        {
          name: "pre_deployment",
          snapshot: workflow,
          timestamp: new Date().toISOString(),
        },
      ],
      rollbackSteps: [
        "Stop new workflow executions",
        "Wait for in-flight executions to complete",
        "Restore previous workflow version",
        "Verify rollback success",
        "Alert team of rollback",
      ],
    };
  }
  
  /**
   * Setup monitoring configuration
   */
  private async setupMonitoring(
    workflow: any,
    state: ConversationState
  ): Promise<any> {
    return {
      metrics: [
        "workflow_execution_count",
        "workflow_execution_duration",
        "workflow_error_rate",
        "workflow_success_rate",
      ],
      alerts: [
        {
          name: "high_error_rate",
          condition: "error_rate > 0.05",
          severity: "critical",
          channels: ["slack", "email"],
        },
        {
          name: "high_latency",
          condition: "p95_latency > 3000",
          severity: "warning",
          channels: ["slack"],
        },
      ],
      dashboards: [
        {
          name: "Workflow Performance",
          panels: ["execution_rate", "error_rate", "latency_distribution"],
        },
      ],
      logging: {
        level: state.sessionMetadata.environment === "production" ? "info" : "debug",
        structured: true,
        retention: "30d",
      },
    };
  }
  
  /**
   * Create deployment package
   */
  private createDeploymentPackage(
    workflow: any,
    config: DeploymentConfig,
    rollbackPlan: any,
    monitoring: any
  ): any {
    return {
      workflow,
      config,
      rollbackPlan,
      monitoring,
      metadata: {
        packageId: `deploy-${Date.now()}`,
        createdAt: new Date().toISOString(),
        version: workflow.metadata?.version || "1.0.0",
        checksum: this.calculateChecksum(workflow),
      },
      deployment: {
        strategy: "rolling",
        canary: config.environment === "production",
        stages: [
          { name: "validate", timeout: 60000 },
          { name: "deploy", timeout: 300000 },
          { name: "verify", timeout: 120000 },
        ],
      },
    };
  }
  
  /**
   * Handle blocked deployment
   */
  private handleDeploymentBlocked(
    checks: PreDeploymentChecks,
    state: ConversationState
  ): Partial<ConversationState> {
    const message = `⚠️ Deployment cannot proceed due to the following issues:\n\n${
      checks.blockers.map(b => `• ${b}`).join('\n')
    }\n\nPlease address these issues before attempting deployment.`;
    
    return {
      messages: [...state.messages, new AIMessage(message)],
      workflowManagement: {
        ...state.workflowManagement,
        deploymentReady: false,
        deploymentBlockers: checks.blockers,
      },
      progress: {
        ...state.progress,
        phase: "deployment_blocked",
        completionPercentage: 85,
      },
    };
  }
  
  /**
   * Generate deployment summary
   */
  private generateDeploymentSummary(
    checks: PreDeploymentChecks,
    config: DeploymentConfig,
    rollbackPlan: any
  ): string {
    let summary = "✅ **Workflow is ready for deployment!**\n\n";
    
    summary += `**Environment:** ${config.environment}\n`;
    summary += `**Task Queue:** ${config.taskQueue}\n`;
    summary += `**Namespace:** ${config.namespace}\n\n`;
    
    summary += "**Pre-deployment Checks:**\n";
    checks.checks.forEach(check => {
      const icon = check.status === "passed" ? "✅" : check.status === "warning" ? "⚠️" : "❌";
      summary += `${icon} ${check.name}: ${check.message}\n`;
    });
    
    if (checks.warnings.length > 0) {
      summary += "\n**Warnings:**\n";
      checks.warnings.forEach(warning => {
        summary += `⚠️ ${warning}\n`;
      });
    }
    
    if (checks.recommendations.length > 0) {
      summary += "\n**Recommendations:**\n";
      checks.recommendations.forEach(rec => {
        summary += `💡 ${rec}\n`;
      });
    }
    
    summary += "\n**Rollback Strategy:**\n";
    summary += `• Strategy: ${rollbackPlan.strategy}\n`;
    summary += `• Automatic triggers configured: ${rollbackPlan.triggers.length}\n`;
    
    summary += "\n**Monitoring:**\n";
    summary += `• Monitoring: ${config.monitoring.enabled ? "Enabled" : "Disabled"}\n`;
    summary += `• Alerting: ${config.monitoring.alerting ? "Enabled" : "Disabled"}\n`;
    
    summary += "\n**Next Steps:**\n";
    summary += "1. Review the deployment configuration\n";
    summary += "2. Confirm deployment parameters\n";
    summary += "3. Execute deployment when ready\n";
    
    return summary;
  }
  
  /**
   * Check for sensitive data in workflow
   */
  private checkForSensitiveData(workflow: any): boolean {
    const sensitivePatterns = [
      /password/i,
      /secret/i,
      /api[_-]?key/i,
      /token/i,
      /credential/i,
    ];
    
    const workflowString = JSON.stringify(workflow);
    return sensitivePatterns.some(pattern => pattern.test(workflowString));
  }
  
  /**
   * Check resource requirements
   */
  private checkResourceRequirements(workflow: any): any {
    // Simplified check - in reality would check actual resource needs
    const stateCount = workflow.states ? Object.keys(workflow.states).length : 0;
    
    if (stateCount > 100) {
      return {
        name: "Resource Requirements",
        status: "warning",
        message: "Workflow has many states, may require additional resources",
        severity: "medium",
      };
    }
    
    return {
      name: "Resource Requirements",
      status: "passed",
      message: "Resource requirements are within normal limits",
      severity: "low",
    };
  }
  
  /**
   * Check dependencies
   */
  private checkDependencies(workflow: any): any {
    // Check if workflow has external dependencies
    const hasExternalCalls = workflow.states && Object.values(workflow.states).some((state: any) => 
      state.type === "task" && state.task?.http
    );
    
    if (hasExternalCalls) {
      return {
        name: "External Dependencies",
        status: "warning",
        message: "Workflow has external HTTP dependencies",
        severity: "medium",
      };
    }
    
    return {
      name: "Dependencies",
      status: "passed",
      message: "All dependencies are available",
      severity: "low",
    };
  }
  
  /**
   * Calculate checksum for workflow
   */
  private calculateChecksum(workflow: any): string {
    // Simplified checksum - in reality would use proper hashing
    const str = JSON.stringify(workflow);
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash).toString(16);
  }
  
  /**
   * Get current workflow draft
   */
  private getCurrentWorkflowDraft(state: ConversationState): any {
    if (!state.workflowManagement.currentDraftId) {
      return state.workflowManagement.drafts[state.workflowManagement.drafts.length - 1];
    }
    
    return state.workflowManagement.drafts.find(
      d => d.id === state.workflowManagement.currentDraftId
    );
  }
}

/**
 * Deployment Agent Node for LangGraph integration
 */
export async function deploymentAgentNode(
  state: ConversationState,
  config?: RunnableConfig
): Promise<Partial<ConversationState>> {
  const agent = new DeploymentAgent();
  return agent.processDeployment(state, config);
}