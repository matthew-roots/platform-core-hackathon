/**
 * Analysis Routes
 * Intent analysis and text understanding endpoints
 */

import { api } from "encore.dev/api";
import log from "encore.dev/log";
import { IntentAnalysisRequestDto, IntentAnalysisResponseDto } from "../dto";
import { getAuthData } from "~encore/auth";
import { requireAuth } from "../middleware/auth.middleware";
import {
  handleError,
  validateRequired,
  validateString,
  sanitizeInput,
  isValidAnalysisType,
} from "../middleware/error.middleware";
import { MetricsService, RequestMetric } from "../services/metrics.service";
import { getIntelligenceService } from "../services/intelligence.service";

// Initialize services
const metricsService = new MetricsService();

// Get the real intelligence service
const intelligenceService = getIntelligenceService();

/**
 * Analyze user intent from natural language input
 * Used for understanding what the user wants to accomplish
 */
export const analyzeIntent = api(
  {
    method: "POST",
    path: "/intelligence/analyze-intent",
    auth: true,
  },
  async (request: IntentAnalysisRequestDto): Promise<IntentAnalysisResponseDto> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Authenticate user
      const authContext = requireAuth();

      // Validate required fields
      validateRequired(request.message, "message");

      // Validate and sanitize input
      const message = sanitizeInput(validateString(request.message, "message"));

      // Validate analysis type if provided
      if (request.analysis_type && !isValidAnalysisType(request.analysis_type)) {
        throw new Error("Invalid analysis type. Must be one of: intent, entity, sentiment, workflow, analytics, general");
      }

      log.info("Analyzing intent", {
        userId: authContext.userId,
        organizationId: authContext.organizationId,
        messageLength: message.length,
        analysisType: request.analysis_type,
        hasContext: !!request.context,
      });

      // Analyze intent through the intelligence service
      const response = await intelligenceService.analyzeIntent({
        message,
        context: request.context,
        analysis_type: request.analysis_type || "intent",
      });

      log.info("Intent analysis completed", {
        userId: authContext.userId,
        primaryIntent: response.primary_intent,
        confidence: response.confidence,
        workflowRelated: response.workflow_related,
        analyticsRelated: response.analytics_related,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error analyzing intent", {
        error,
        messageLength: request?.message?.length,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/analyze-intent",
        message: request?.message?.substring(0, 100), // Log first 100 chars for debugging
      });
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/analyze-intent",
        method: "POST",
        statusCode,
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
        error,
      };
      metricsService.recordRequest(metric);
    }
  }
);

/**
 * Analyze text for specific entities and patterns
 * Extended analysis beyond basic intent recognition
 */
export const analyzeText = api(
  {
    method: "POST",
    path: "/intelligence/analyze-text",
    auth: true,
  },
  async (request: {
    text: string;
    analysis_types: string[];
    context?: Record<string, any>;
  }): Promise<{
    entities: Record<string, any>;
    patterns: string[];
    categories: string[];
    sentiment: {
      polarity: number;
      confidence: number;
    };
    complexity: "low" | "medium" | "high";
    language: string;
    processing_time: number;
  }> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Authenticate user
      const authContext = requireAuth();

      // Validate required fields
      validateRequired(request.text, "text");
      validateRequired(request.analysis_types, "analysis_types");

      // Validate and sanitize input
      const text = sanitizeInput(validateString(request.text, "text"));

      if (!Array.isArray(request.analysis_types)) {
        throw new Error("analysis_types must be an array");
      }

      log.info("Analyzing text", {
        userId: authContext.userId,
        organizationId: authContext.organizationId,
        textLength: text.length,
        analysisTypes: request.analysis_types,
        hasContext: !!request.context,
      });

      // Mock analysis - in real implementation, this would call the LLM service
      const response = {
        entities: {
          workflow_terms: ["process", "automation", "data"],
          technical_terms: ["API", "database", "integration"],
          business_terms: ["efficiency", "optimization", "metrics"],
        },
        patterns: [
          "workflow_creation_request",
          "data_processing_need",
          "automation_opportunity",
        ],
        categories: ["workflow", "technical", "business_process"],
        sentiment: {
          polarity: 0.1 + Math.random() * 0.8, // 0.1 to 0.9 (positive bias)
          confidence: 0.7 + Math.random() * 0.3,
        },
        complexity: text.length > 500 ? "high" : text.length > 200 ? "medium" : "low" as const,
        language: "en", // Simplified detection
        processing_time: Date.now() - startTime,
      };

      log.info("Text analysis completed", {
        userId: authContext.userId,
        complexity: response.complexity,
        sentiment: response.sentiment.polarity,
        entitiesFound: Object.keys(response.entities).length,
        processingTime: Date.now() - startTime,
      });

      return response; // TODO

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error analyzing text", {
        error,
        textLength: request?.text?.length,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/analyze-text",
        textLength: request?.text?.length,
      });
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/analyze-text",
        method: "POST",
        statusCode,
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
        error,
      };
      metricsService.recordRequest(metric);
    }
  }
);

/**
 * Extract structured data from unstructured text
 * Useful for parsing requirements, specifications, etc.
 */
export const extractStructuredData = api(
  {
    method: "POST",
    path: "/intelligence/extract-data",
    auth: true,
  },
  async (request: {
    text: string;
    schema?: Record<string, any>;
    extraction_type: "requirements" | "specifications" | "steps" | "general";
  }): Promise<{
    structured_data: Record<string, any>;
    confidence: number;
    extraction_metadata: {
      fields_extracted: number;
      confidence_by_field: Record<string, number>;
      missing_fields: string[];
    };
  }> => {
    const startTime = Date.now();
    let statusCode = 200;
    let error: string | undefined;

    try {
      // Authenticate user
      const authContext = requireAuth();

      // Validate required fields
      validateRequired(request.text, "text");
      validateRequired(request.extraction_type, "extraction_type");

      // Validate extraction type
      const validTypes = ["requirements", "specifications", "steps", "general"];
      if (!validTypes.includes(request.extraction_type)) {
        throw new Error("Invalid extraction type");
      }

      const text = sanitizeInput(validateString(request.text, "text"));

      log.info("Extracting structured data", {
        userId: authContext.userId,
        organizationId: authContext.organizationId,
        textLength: text.length,
        extractionType: request.extraction_type,
        hasSchema: !!request.schema,
      });

      // Mock extraction - in real implementation, this would use LLM with structured output
      const mockExtraction = this.generateMockStructuredData(request.extraction_type); // TODO

      const response = {
        structured_data: mockExtraction.data,
        confidence: 0.8 + Math.random() * 0.2,
        extraction_metadata: {
          fields_extracted: Object.keys(mockExtraction.data).length,
          confidence_by_field: mockExtraction.fieldConfidence,
          missing_fields: mockExtraction.missingFields,
        },
      };

      log.info("Data extraction completed", {
        userId: authContext.userId,
        fieldsExtracted: response.extraction_metadata.fields_extracted,
        confidence: response.confidence,
        processingTime: Date.now() - startTime,
      });

      return response;

    } catch (err) {
      statusCode = err instanceof Error && 'status' in err ? (err as any).status : 500;
      error = err instanceof Error ? err.message : String(err);

      log.error("Error extracting structured data", {
        error,
        extractionType: request?.extraction_type,
        processingTime: Date.now() - startTime,
      });

      handleError(err, {
        endpoint: "/intelligence/extract-data",
        extractionType: request?.extraction_type,
      });
    } finally {
      // Record metrics
      const metric: RequestMetric = {
        endpoint: "/intelligence/extract-data",
        method: "POST",
        statusCode,
        processingTime: Date.now() - startTime,
        timestamp: Date.now(),
        error,
      };
      metricsService.recordRequest(metric);
    }
  }
);

// Helper function for mock data generation
type ExtractionType = "requirements" | "specifications" | "steps" | "general";
function generateMockStructuredData(extractionType: ExtractionType) {
  const mockData = {
    requirements: {
      data: {
        functional_requirements: [
          "Process data automatically",
          "Generate reports",
          "Send notifications",
        ],
        non_functional_requirements: [
          "Handle 1000+ records per day",
          "99.9% uptime",
          "Response time < 2 seconds",
        ],
        stakeholders: ["business_users", "technical_team"],
        priority: "high",
        deadline: "Q1 2024",
      },
      fieldConfidence: {
        functional_requirements: 0.9,
        non_functional_requirements: 0.8,
        stakeholders: 0.7,
        priority: 0.85,
        deadline: 0.6,
      },
      missingFields: ["budget", "compliance_requirements"],
    },
    specifications: {
      data: {
        system_architecture: "microservices",
        data_sources: ["database", "api", "file_upload"],
        output_formats: ["json", "csv", "pdf"],
        security_requirements: ["authentication", "encryption", "audit_logs"],
        scalability: "horizontal",
      },
      fieldConfidence: {
        system_architecture: 0.85,
        data_sources: 0.9,
        output_formats: 0.95,
        security_requirements: 0.8,
        scalability: 0.75,
      },
      missingFields: ["performance_benchmarks"],
    },
    steps: {
      data: {
        process_steps: [
          { step: 1, action: "Extract data", description: "Pull data from source systems" },
          { step: 2, action: "Transform data", description: "Apply business rules and formatting" },
          { step: 3, action: "Validate data", description: "Check data quality and completeness" },
          { step: 4, action: "Load data", description: "Store processed data in target system" },
        ],
        dependencies: ["source_system_access", "transformation_rules"],
        estimated_duration: "2-4 hours",
      },
      fieldConfidence: {
        process_steps: 0.9,
        dependencies: 0.8,
        estimated_duration: 0.7,
      },
      missingFields: ["error_handling", "rollback_procedures"],
    },
    general: {
      data: {
        key_concepts: ["automation", "efficiency", "data_processing"],
        action_items: ["setup_environment", "configure_connections", "test_workflow"],
        stakeholders: ["data_team", "business_users"],
        timeline: "2_weeks",
      },
      fieldConfidence: {
        key_concepts: 0.85,
        action_items: 0.8,
        stakeholders: 0.75,
        timeline: 0.7,
      },
      missingFields: ["success_criteria"],
    },
  };

  return mockData[extractionType] || mockData.general;
}
