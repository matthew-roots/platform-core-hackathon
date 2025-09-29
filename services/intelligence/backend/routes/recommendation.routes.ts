/**
 * Recommendation Routes
 * Workflow and optimization recommendation endpoints
 */

import { api } from "encore.dev/api";
import log from "encore.dev/log";
import { RecommendationRequestDto, RecommendationResponseDto } from "../dto";
import { requireAuth, validateOrganizationAccess } from "../middleware/auth.middleware";
import {
  handleError,
  validateRequired,
  validateObject,
  validateOrganizationId,
} from "../middleware/error.middleware";
import { MetricsService, RequestMetric } from "../services/metrics.service";
import { getIntelligenceService } from "../services/intelligence.service";

// Initialize services
const metricsService = new MetricsService();

// Get the real intelligence service
const intelligenceService = getIntelligenceService();

/**
 * Generate workflow recommendations based on requirements
 * Provides suggestions for workflow creation and optimization
 */
export const generateRecommendations = api(
  {
    method: "POST",
    path: "/intelligence/generate-recommendations",
    auth: true,
  },
  async (request: RecommendationRequestDto): Promise<RecommendationResponseDto> => { // TODO undefined return added for no return in catch/finally blocks
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Authenticate and validate access
      const authContext = requireAuth();

      // Validate required fields
      validateRequired(request.requirements, "requirements");
      validateRequired(request.similar_workflows, "similar_workflows");
      validateRequired(request.user_context, "user_context");
      validateRequired(request.organization_id, "organization_id");

      // Validate types
      const requirements = validateObject(request.requirements, "requirements");
      const similarWorkflows = Array.isArray(request.similar_workflows)
        ? request.similar_workflows
        : [];
      const userContext = validateObject(request.user_context, "user_context");
      const organizationId = validateOrganizationId(request.organization_id);

      // Check organization access
      validateOrganizationAccess(authContext, organizationId);

      log.info("Generating workflow recommendations", {
        userId: authContext.userId,
        organizationId,
        requirementsKeys: Object.keys(requirements),
        similarWorkflowCount: similarWorkflows.length,
        userContextKeys: Object.keys(userContext),
      });

      // Generate recommendations through the intelligence service
      const response = await intelligenceService.generateRecommendations({
        requirements,
        similar_workflows: similarWorkflows,
        user_context: userContext,
        organization_id: organizationId,
      });

      log.info("Recommendations generated successfully", {
        userId: authContext.userId,
        organizationId,
        recommendationCount: response.recommendations.length,
        confidence: response.confidence,
        complexity: response.complexity,
        hasWorkflowSpec: !!response.workflowRevision?.specification, // unsure on usage here since workflow_specification is deprecated
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error generating recommendations", {
        error,
        organizationId: request?.organization_id,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/generate-recommendations",
        organizationId: request?.organization_id,
      });
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/generate-recommendations",
        method: "POST",
        statusCode,
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
        organizationId: request?.organization_id,
        error,
      };
      metricsService.recordRequest(metric);
    }
  }
);

/**
 * Get optimization suggestions for existing workflows
 * Analyzes current workflows and suggests improvements
 */
export const getOptimizationSuggestions = api(
  {
    method: "POST",
    path: "/intelligence/optimize-workflow",
    auth: true,
  },
  async (request: {
    workflow_spec: Record<string, any>;
    performance_metrics?: Record<string, any>;
    organization_id: string;
    optimization_goals?: string[];
  }): Promise<{
    suggestions: Array<{
      type: "performance" | "cost" | "reliability" | "maintainability";
      title: string;
      description: string;
      impact: "low" | "medium" | "high";
      effort: "low" | "medium" | "high";
      priority: number;
      implementation_steps: string[];
    }>;
    optimized_spec?: Record<string, any>;
    estimated_improvements: {
      performance_gain: string;
      cost_reduction: string;
      reliability_improvement: string;
    };
    confidence: number;
    reasoning: string;
  }> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Authenticate and validate access
      const authContext = requireAuth();

      // Validate required fields
      validateRequired(request.workflow_spec, "workflow_spec");
      validateRequired(request.organization_id, "organization_id");

      const workflowSpec = validateObject(request.workflow_spec, "workflow_spec");
      const organizationId = validateOrganizationId(request.organization_id);

      // Check organization access
      validateOrganizationAccess(authContext, organizationId);

      log.info("Generating optimization suggestions", {
        userId: authContext.userId,
        organizationId,
        workflowName: workflowSpec.name || "unnamed",
        hasMetrics: !!request.performance_metrics,
        goalCount: request.optimization_goals?.length || 0,
      });

      // Generate mock optimization suggestions
      const suggestions = [
        {
          type: "performance" as const,
          title: "Parallel Processing",
          description: "Execute independent steps in parallel to reduce total execution time",
          impact: "high" as const,
          effort: "medium" as const,
          priority: 1,
          implementation_steps: [
            "Identify independent workflow steps",
            "Configure parallel execution blocks",
            "Add synchronization points",
            "Test parallel execution paths",
          ],
        },
        {
          type: "reliability" as const,
          title: "Error Handling Enhancement",
          description: "Add comprehensive error handling and retry mechanisms",
          impact: "high" as const,
          effort: "low" as const,
          priority: 2,
          implementation_steps: [
            "Add try-catch blocks to critical steps",
            "Implement exponential backoff retry logic",
            "Configure dead letter queues",
            "Add monitoring and alerting",
          ],
        },
        {
          type: "cost" as const,
          title: "Resource Optimization",
          description: "Optimize resource allocation based on actual usage patterns",
          impact: "medium" as const,
          effort: "low" as const,
          priority: 3,
          implementation_steps: [
            "Analyze current resource usage",
            "Right-size compute resources",
            "Implement auto-scaling",
            "Monitor cost metrics",
          ],
        },
      ];

      const response = {
        suggestions,
        optimized_spec: {
          ...workflowSpec,
          optimizations_applied: suggestions.map(s => s.type),
          version: `${workflowSpec.version || "1.0"}-optimized`,
        },
        estimated_improvements: {
          performance_gain: "25-40% faster execution",
          cost_reduction: "15-30% lower operational costs",
          reliability_improvement: "99.9% uptime target achievable",
        },
        confidence: 0.85,
        reasoning: "Suggestions based on common workflow optimization patterns and best practices.",
      };

      log.info("Optimization suggestions generated", {
        userId: authContext.userId,
        organizationId,
        suggestionCount: suggestions.length,
        confidence: response.confidence,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error generating optimization suggestions", {
        error,
        organizationId: request?.organization_id,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/optimize-workflow",
        organizationId: request?.organization_id,
      });
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/optimize-workflow",
        method: "POST",
        statusCode,
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
        organizationId: request?.organization_id,
        error,
      };
      metricsService.recordRequest(metric);
    }
  }
);

/**
 * Get workflow template recommendations based on use case
 * Suggests pre-built templates that match user requirements
 */
export const getTemplateRecommendations = api(
  {
    method: "POST",
    path: "/intelligence/recommend-templates",
    auth: true,
  },
  async (request: {
    use_case: string;
    industry?: string;
    complexity_preference: "simple" | "moderate" | "advanced";
    required_features?: string[];
    organization_id: string;
  }): Promise<{
    templates: Array<{
      id: string;
      name: string;
      description: string;
      use_cases: string[];
      complexity: "simple" | "moderate" | "advanced";
      features: string[];
      estimated_setup_time: string;
      popularity_score: number;
      match_confidence: number;
      preview_spec: Record<string, any>;
    }>;
    customization_suggestions: string[];
    implementation_guide: {
      steps: string[];
      estimated_time: string;
      prerequisites: string[];
    };
  }> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Authenticate and validate access
      const authContext = requireAuth();

      // Validate required fields
      validateRequired(request.use_case, "use_case");
      validateRequired(request.complexity_preference, "complexity_preference");
      validateRequired(request.organization_id, "organization_id");

      const organizationId = validateOrganizationId(request.organization_id);

      // Check organization access
      validateOrganizationAccess(authContext, organizationId);

      const validComplexities = ["simple", "moderate", "advanced"];
      if (!validComplexities.includes(request.complexity_preference)) {
        throw new Error("Invalid complexity preference");
      }

      log.info("Getting template recommendations", {
        userId: authContext.userId,
        organizationId,
        useCase: request.use_case,
        industry: request.industry,
        complexity: request.complexity_preference,
        requiredFeatures: request.required_features?.length || 0,
      });

      // Generate mock template recommendations
      const templates = [
        {
          id: "template_data_pipeline",
          name: "Data Processing Pipeline",
          description: "ETL workflow for batch data processing with validation and error handling",
          use_cases: ["data_processing", "etl", "batch_jobs"],
          complexity: "moderate" as const,
          features: ["data_validation", "error_handling", "scheduling", "monitoring"],
          estimated_setup_time: "2-4 hours",
          popularity_score: 0.9,
          match_confidence: 0.85,
          preview_spec: {
            name: "Data Pipeline Template",
            steps: ["extract", "validate", "transform", "load"],
            triggers: [{ type: "schedule", cron: "0 2 * * *" }],
          },
        },
        {
          id: "template_api_workflow",
          name: "API Integration Workflow",
          description: "Workflow for integrating with external APIs with retry logic and rate limiting",
          use_cases: ["api_integration", "data_sync", "real_time_processing"],
          complexity: "simple" as const,
          features: ["api_calls", "retry_logic", "rate_limiting", "authentication"],
          estimated_setup_time: "1-2 hours",
          popularity_score: 0.8,
          match_confidence: 0.75,
          preview_spec: {
            name: "API Integration Template",
            steps: ["authenticate", "fetch_data", "process_response", "store_data"],
            triggers: [{ type: "webhook" }],
          },
        },
        {
          id: "template_ml_pipeline",
          name: "Machine Learning Pipeline",
          description: "End-to-end ML pipeline with data prep, training, and deployment",
          use_cases: ["machine_learning", "model_training", "data_science"],
          complexity: "advanced" as const,
          features: ["data_preprocessing", "model_training", "validation", "deployment"],
          estimated_setup_time: "1-2 days",
          popularity_score: 0.7,
          match_confidence: 0.6,
          preview_spec: {
            name: "ML Pipeline Template",
            steps: ["data_prep", "feature_engineering", "train_model", "validate", "deploy"],
            triggers: [{ type: "data_change" }],
          },
        },
      ];

      // Filter templates based on complexity preference and use case
      const filteredTemplates = templates.filter(template => {
        const complexityMatch = template.complexity === request.complexity_preference ||
          (request.complexity_preference === "advanced" && template.complexity !== "simple");
        const useCaseMatch = template.use_cases.some(uc =>
          uc.includes(request.use_case.toLowerCase()) ||
          request.use_case.toLowerCase().includes(uc)
        );
        return complexityMatch && useCaseMatch;
      });

      const response = {
        templates: filteredTemplates.length > 0 ? filteredTemplates : templates.slice(0, 2),
        customization_suggestions: [
          "Add environment-specific configuration",
          "Customize error handling for your use case",
          "Add monitoring and alerting",
          "Configure security settings",
        ],
        implementation_guide: {
          steps: [
            "Select the most suitable template",
            "Customize configuration parameters",
            "Set up required connections and credentials",
            "Test the workflow with sample data",
            "Deploy to production environment",
          ],
          estimated_time: "4-8 hours",
          prerequisites: [
            "Access to data sources",
            "Required credentials and permissions",
            "Development environment setup",
          ],
        },
      };

      log.info("Template recommendations generated", {
        userId: authContext.userId,
        organizationId,
        templateCount: response.templates.length,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error getting template recommendations", {
        error,
        organizationId: request?.organization_id,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/recommend-templates",
        organizationId: request?.organization_id,
      });
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/recommend-templates",
        method: "POST",
        statusCode,
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
        organizationId: request?.organization_id,
        error,
      };
      metricsService.recordRequest(metric);
    }
  }
);
