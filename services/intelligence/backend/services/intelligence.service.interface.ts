/**
 * Intelligence Service Interface
 * Defines the contract for LLM implementations
 */

import {
  ProcessRequestDto,
  ProcessResponseDto,
  ProcessStreamResponseDto,
  IntentAnalysisRequestDto,
  IntentAnalysisResponseDto,
  RecommendationRequestDto,
  RecommendationResponseDto,
  SynthesisRequestDto,
  SynthesisResponseDto,
  CapabilitiesResponseDto,
} from "../dto";

export interface IIntelligenceService {
  /**
   * Process a conversational request through the intelligence layer
   * This is the main entry point for meta-agent interactions
   */
  processRequest(request: ProcessRequestDto): Promise<ProcessResponseDto>;

  /**
   * Process a streaming conversational request through the intelligence layer
   * Returns streaming responses for real-time user interaction
   */
  processStreamingRequest(request: ProcessRequestDto): Promise<ProcessStreamResponseDto>;

  /**
   * Analyze user intent from natural language input
   * Used for understanding what the user wants to accomplish
   */
  analyzeIntent(request: IntentAnalysisRequestDto): Promise<IntentAnalysisResponseDto>;

  /**
   * Generate workflow recommendations based on requirements
   * Provides suggestions for workflow creation and optimization
   */
  generateRecommendations(request: RecommendationRequestDto): Promise<RecommendationResponse>;

  /**
   * Synthesize multi-modal responses combining conversation, analytics, and workflows
   * Creates comprehensive responses that can include text, visualizations, and next steps
   */
  synthesizeResponse(request: SynthesisRequestDto): Promise<SynthesisResponseDto>;

  /**
   * Get service capabilities and limitations
   * Returns information about what the service can do
   */
  getCapabilities(): Promise<CapabilitiesResponseDto>;

  /**
   * Check if the service is healthy and ready to process requests
   */
  healthCheck(): Promise<{ healthy: boolean; details?: any }>;
}

export interface IIntelligenceProvider {
  /**
   * Initialize the provider with configuration
   */
  initialize(config: IntelligenceConfig): Promise<void>;

  /**
   * Shutdown the provider and cleanup resources
   */
  shutdown(): Promise<void>;

  /**
   * Get provider-specific metrics
   */
  getProviderMetrics(): Promise<Record<string, any>>;
}

export interface IntelligenceConfig {
  provider: "langgraph" | "openai" | "anthropic" | "mock";
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  timeout?: number;
  retries?: number;
  temperature?: number;
  maxTokens?: number;
  features?: {
    intentAnalysis: boolean;
    workflowGeneration: boolean;
    analyticsIntegration: boolean;
    multiModalResponse: boolean;
  };
}

// Mock Implementation for Development and Testing
export class MockIntelligenceService implements IIntelligenceService {
  private config: IntelligenceConfig;

  constructor(config: IntelligenceConfig) {
    this.config = config;
  }

  async processRequest(request: ProcessRequestDto): Promise<ProcessResponseDto> {
    // Simulate processing delay
    await this.delay(100 + Math.random() * 500);

    // Generate mock response based on input
    const response: ProcessResponseDto = {
      message: this.generateMockMessage(request.message, request.conversation_step),
      action: this.determineAction(request.message),
      conversation_context: {
        step: this.getNextStep(request.conversation_step),
        intent: this.extractMockIntent(request.message),
        confidence: 0.8 + Math.random() * 0.2,
      },
      ready_to_deploy: request.conversation_step === "confirmation",
    };

    // Add workflow spec if we're in workflow creation mode
    if (request.conversation_step === "workflow_creation") {
      response.workflow_spec = this.generateMockWorkflowSpec();
    }

    // Add recommendations if requested
    if (request.message.toLowerCase().includes("recommend")) {
      response.recommendations = this.generateMockRecommendations();
    }

    return response;
  }

  async analyzeIntent(request: IntentAnalysisRequestDto): Promise<IntentAnalysisResponseDto> {
    await this.delay(50 + Math.random() * 200);

    const message = request.message.toLowerCase();
    
    return {
      primary_intent: this.extractMockIntent(message),
      confidence: 0.7 + Math.random() * 0.3,
      secondary_intents: this.extractSecondaryIntents(message),
      entities: this.extractMockEntities(message),
      workflow_related: message.includes("workflow") || message.includes("process"),
      analytics_related: message.includes("analytic") || message.includes("report") || message.includes("data"),
      requires_context: !this.isStandaloneQuery(message),
    };
  }

  async generateRecommendations(request: RecommendationRequestDto): Promise<RecommendationResponse> {
    await this.delay(200 + Math.random() * 800);

    return {
      recommendations: this.generateMockRecommendations(),
      workflow_specification: this.generateMockWorkflowSpec(),
      confidence: 0.75 + Math.random() * 0.25,
      reasoning: "Based on similar workflows and user context, I recommend these options.",
      alternatives: this.generateMockAlternatives(),
      complexity: this.assessComplexity(request.requirements),
      generated_at: new Date().toISOString(),
    };
  }

  async synthesizeResponse(request: SynthesisRequestDto): Promise<SynthesisResponseDto> {
    await this.delay(300 + Math.random() * 700);

    return {
      message: this.generateSynthesizedMessage(request.response_type),
      next_question: this.generateNextQuestion(request.conversation_context),
      conversation_state: "active",
      progress: { completion_percentage: Math.round(Math.random() * 100) },
      analytics_summary: "Key metrics show positive trends in the last 30 days.",
      visualizations: ["chart", "table", "graph"],
      insights: [
        "Process efficiency has improved by 15%",
        "User engagement is trending upward",
        "Resource utilization is optimal",
      ],
      workflow_spec: request.response_type === "workflow_specification" ? this.generateMockWorkflowSpec() : undefined,
      validation: { is_valid: true, warnings: [] },
      next_steps: [
        "Review generated workflow",
        "Test with sample data",
        "Deploy to staging environment",
      ],
      action_items: [
        { task: "Set up monitoring", priority: "high", assigned_to: "system" },
        { task: "Create documentation", priority: "medium", assigned_to: "user" },
      ],
      confidence: 0.85 + Math.random() * 0.15,
      reasoning: "Synthesized response based on conversation context and available data.",
      generated_at: new Date().toISOString(),
    };
  }

  async getCapabilities(): Promise<CapabilitiesResponseDto> {
    return {
      features: [
        "conversational_ai",
        "intent_analysis",
        "workflow_generation",
        "analytics_integration",
        "multi_modal_response",
      ],
      models: ["mock-gpt-4", "mock-claude-3"],
      limitations: {
        max_context_length: 32000,
        supported_languages: ["en", "es", "fr"],
        rate_limits: { requests_per_minute: 60 },
      },
      version: "1.0.0-mock",
    };
  }

  async healthCheck(): Promise<{ healthy: boolean; details?: any }> {
    return {
      healthy: true,
      details: {
        provider: this.config.provider,
        status: "operational",
        latency: Math.round(50 + Math.random() * 100),
      },
    };
  }

  // Helper methods for mock responses

  private async delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private generateMockMessage(input: string, step: string): string {
    const messages = {
      greeting: "Hello! I'm here to help you create workflows and analyze your data. What would you like to do today?",
      requirements_gathering: "I understand you want to create a workflow. Can you tell me more about what you're trying to accomplish?",
      workflow_creation: "Based on your requirements, I've designed a workflow that should meet your needs. Would you like to review it?",
      confirmation: "Great! Your workflow is ready to deploy. Would you like me to proceed?",
      deployment: "Your workflow has been successfully deployed and is now running.",
    };

    return messages[step as keyof typeof messages] || `I understand you said: "${input}". How can I help you further?`;
  }

  private determineAction(message: string): string {
    const lowerMessage = message.toLowerCase();
    
    if (lowerMessage.includes("create") || lowerMessage.includes("build")) {
      return "create_workflow";
    }
    if (lowerMessage.includes("analyze") || lowerMessage.includes("report")) {
      return "analyze_data";
    }
    if (lowerMessage.includes("recommend") || lowerMessage.includes("suggest")) {
      return "provide_recommendations";
    }
    if (lowerMessage.includes("help") || lowerMessage.includes("how")) {
      return "provide_guidance";
    }
    
    return "continue_conversation";
  }

  private getNextStep(currentStep: string): string {
    const stepFlow = {
      greeting: "requirements_gathering",
      requirements_gathering: "workflow_creation",
      workflow_creation: "confirmation",
      confirmation: "deployment",
      deployment: "completed",
    };

    return stepFlow[currentStep as keyof typeof stepFlow] || "requirements_gathering";
  }

  private extractMockIntent(message: string): string {
    const intents = [
      "create_workflow",
      "analyze_data",
      "get_recommendations",
      "ask_question",
      "request_help",
      "provide_feedback",
    ];

    // Simple keyword matching for mock
    if (message.includes("create") || message.includes("build")) return "create_workflow";
    if (message.includes("analyze") || message.includes("data")) return "analyze_data";
    if (message.includes("recommend")) return "get_recommendations";
    if (message.includes("help")) return "request_help";
    
    return intents[Math.floor(Math.random() * intents.length)];
  }

  private extractSecondaryIntents(message: string): string[] {
    const allIntents = ["workflow_related", "analytics_related", "help_seeking"];
    return allIntents.slice(0, Math.floor(Math.random() * 3));
  }

  private extractMockEntities(message: string): Record<string, any> {
    return {
      workflow_type: "data_processing",
      data_source: "database",
      frequency: "daily",
      priority: "high",
    };
  }

  private isStandaloneQuery(message: string): boolean {
    const standaloneKeywords = ["what", "how", "when", "where", "why"];
    return standaloneKeywords.some(keyword => message.includes(keyword));
  }

  private generateMockRecommendations(): Array<Record<string, any>> {
    return [
      {
        id: "rec_1",
        title: "Automated Data Pipeline",
        description: "Set up an automated pipeline for data processing",
        confidence: 0.9,
        effort: "medium",
      },
      {
        id: "rec_2",
        title: "Real-time Analytics Dashboard",
        description: "Create a dashboard for monitoring key metrics",
        confidence: 0.8,
        effort: "high",
      },
    ];
  }

  private generateMockWorkflowSpec(): Record<string, any> {
    return {
      name: "Data Processing Workflow",
      version: "1.0",
      steps: [
        { id: "extract", name: "Extract Data", type: "data_extraction" },
        { id: "transform", name: "Transform Data", type: "data_transformation" },
        { id: "load", name: "Load Data", type: "data_loading" },
      ],
      triggers: [{ type: "schedule", cron: "0 9 * * *" }],
      metadata: { created_by: "intelligence_service" },
    };
  }

  private generateMockAlternatives(): Array<Record<string, any>> {
    return [
      { name: "Alternative A", pros: ["Fast", "Simple"], cons: ["Limited features"] },
      { name: "Alternative B", pros: ["Feature-rich"], cons: ["Complex", "Slow"] },
    ];
  }

  private assessComplexity(requirements: Record<string, any>): string {
    const complexities = ["low", "medium", "high"];
    return complexities[Math.floor(Math.random() * complexities.length)];
  }

  private generateSynthesizedMessage(responseType: string): string {
    const messages = {
      conversational: "Based on our conversation, I understand you want to improve your data processing workflow.",
      analytical: "The data analysis shows several opportunities for optimization.",
      workflow_specification: "I've created a comprehensive workflow specification for your use case.",
      recommendation: "Here are my top recommendations based on your requirements.",
      summary: "To summarize our conversation: you're looking to automate your data pipeline.",
    };

    return messages[responseType as keyof typeof messages] || "Here's what I understand from our conversation so far.";
  }

  private generateNextQuestion(context: Record<string, any>): string {
    const questions = [
      "What data sources would you like to include?",
      "How often should this workflow run?",
      "Are there any specific requirements I should know about?",
      "Would you like to add error handling to this workflow?",
    ];

    return questions[Math.floor(Math.random() * questions.length)];
  }
}

// Type alias for the response interface to match function signature
type RecommendationResponse = RecommendationResponseDto;