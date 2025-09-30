/**
 * RAG (Retrieval-Augmented Generation) Agent
 * 
 * Specialized agent for retrieving relevant patterns, best practices,
 * and knowledge from the workflow library using vector similarity search
 */

import { RunnableConfig } from "@langchain/core/runnables";
import { BaseMessage, HumanMessage, AIMessage, SystemMessage } from "@langchain/core/messages";
import { ChatOpenAI, AzureChatOpenAI } from "@langchain/openai";
import { ChatAnthropic } from "@langchain/anthropic";
import { OpenAIEmbeddings } from "@langchain/openai";
import log from "encore.dev/log";
import { EnhancedState as ConversationState } from "../state/enhanced-state";
import { getLLMConfig } from "../../config/llm.config";
import { traceable } from "langsmith/traceable";

/**
 * Retrieved pattern from knowledge base
 */
export interface RetrievedPattern {
  id: string;
  name: string;
  category: string;
  description: string;
  specification: Record<string, any>;
  useCases: string[];
  benefits: string[];
  limitations: string[];
  similarityScore: number;
  source: string;
  lastUpdated: string;
}

/**
 * Best practice recommendation
 */
export interface BestPractice {
  id: string;
  title: string;
  description: string;
  category: string;
  importance: "critical" | "high" | "medium" | "low";
  implementation: string;
  examples: string[];
  relatedPatterns: string[];
}

/**
 * Knowledge article
 */
export interface KnowledgeArticle {
  id: string;
  title: string;
  summary: string;
  content: string;
  tags: string[];
  relevanceScore: number;
  url?: string;
}

/**
 * RAG retrieval result
 */
export interface RAGResult {
  patterns: RetrievedPattern[];
  bestPractices: BestPractice[];
  articles: KnowledgeArticle[];
  recommendations: string[];
  insights: string[];
  suggestedImprovements: Array<{
    area: string;
    current: string;
    suggested: string;
    rationale: string;
  }>;
}

/**
 * Get configured LLM instance for RAG
 */
function getRAGLLM(): ChatOpenAI | ChatAnthropic {
  const config = getLLMConfig();
  
  if (config.openai.apiKey) {
    const llmConfig: any = {
      model: config.openai.deploymentName || config.openai.model,
      temperature: 0.3, // Lower for accurate retrieval
      maxTokens: 2000,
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
      temperature: 0.3,
      maxTokens: 2000,
      timeout: config.anthropic.timeout,
    });
  } else {
    throw new Error("No LLM API keys configured");
  }
}

/**
 * Get embeddings model for vector search
 */
function getEmbeddings(): OpenAIEmbeddings {
  const config = getLLMConfig();
  
  if (config.openai.apiKey) {
    if (config.openai.apiType === 'azure' && config.openai.endpoint) {
      const instanceName = config.openai.endpoint
        .replace('https://', '')
        .replace('.openai.azure.com/', '')
        .replace('.openai.azure.com', '');
      
      return new OpenAIEmbeddings({
        azureOpenAIApiKey: config.openai.apiKey,
        azureOpenAIApiInstanceName: instanceName,
        azureOpenAIApiDeploymentName: "text-embedding-ada-002",
        azureOpenAIApiVersion: config.openai.apiVersion || "2023-05-15",
      });
    } else {
      return new OpenAIEmbeddings({
        openAIApiKey: config.openai.apiKey,
        model: "text-embedding-3-small",
      });
    }
  } else {
    throw new Error("OpenAI API key required for embeddings");
  }
}

/**
 * RAG Agent class
 */
export class RAGAgent {
  private llm: ChatOpenAI | ChatAnthropic;
  private embeddings: OpenAIEmbeddings;
  private knowledgeBase: Map<string, any>;
  
  constructor() {
    this.llm = getRAGLLM();
    this.embeddings = getEmbeddings();
    this.knowledgeBase = new Map();
    this.initializeKnowledgeBase();
  }
  
  /**
   * Initialize knowledge base with patterns and best practices
   */
  private initializeKnowledgeBase() {
    // In production, this would load from a vector database
    // For now, we'll use a simple in-memory store
    
    // Workflow patterns
    this.knowledgeBase.set("pattern-approval", {
      type: "pattern",
      data: {
        id: "pattern-approval",
        name: "Multi-Level Approval Pattern",
        category: "approval",
        description: "Implements a multi-level approval workflow with escalation",
        specification: {
          states: [
            {
              name: "RequestApproval",
              type: "callback",
              action: { functionRef: "sendApprovalRequest" },
              eventRef: "approvalResponse",
              timeouts: {
                stateExecTimeout: "PT24H",
              },
            },
            {
              name: "CheckApprovalLevel",
              type: "switch",
              dataConditions: [
                {
                  condition: "${ .approval.amount > 10000 }",
                  transition: "ExecutiveApproval",
                },
                {
                  condition: "${ .approval.amount > 1000 }",
                  transition: "ManagerApproval",
                },
              ],
              defaultCondition: "AutoApprove",
            },
          ],
        },
        useCases: ["Purchase orders", "Leave requests", "Budget approvals"],
        benefits: ["Clear escalation path", "Automated routing", "Audit trail"],
        limitations: ["Requires callback infrastructure", "May have delays"],
        source: "enterprise-patterns",
        lastUpdated: "2024-01-15",
      },
    });
    
    this.knowledgeBase.set("pattern-etl", {
      type: "pattern",
      data: {
        id: "pattern-etl",
        name: "ETL Pipeline Pattern",
        category: "data-processing",
        description: "Extract, Transform, Load pattern for data processing",
        specification: {
          states: [
            {
              name: "Extract",
              type: "operation",
              actions: [{ functionRef: "extractData" }],
              transition: "Transform",
            },
            {
              name: "Transform",
              type: "foreach",
              inputCollection: "${ .extractedData }",
              iterationParam: "record",
              actions: [{ functionRef: "transformRecord" }],
              transition: "Load",
            },
            {
              name: "Load",
              type: "operation",
              actions: [{ functionRef: "loadData" }],
              end: true,
            },
          ],
        },
        useCases: ["Data migration", "Report generation", "Analytics pipelines"],
        benefits: ["Scalable processing", "Error recovery", "Progress tracking"],
        limitations: ["Memory constraints for large datasets"],
        source: "data-patterns",
        lastUpdated: "2024-02-01",
      },
    });
    
    // Best practices
    this.knowledgeBase.set("practice-error-handling", {
      type: "practice",
      data: {
        id: "practice-error-handling",
        title: "Comprehensive Error Handling",
        description: "Implement error handling at every level of the workflow",
        category: "reliability",
        importance: "critical",
        implementation: "Add onErrors handlers to states and define retry policies",
        examples: [
          "State-level error handlers with specific error types",
          "Global error handlers for unexpected failures",
          "Compensating transactions for rollback",
        ],
        relatedPatterns: ["pattern-retry", "pattern-circuit-breaker"],
      },
    });
    
    this.knowledgeBase.set("practice-idempotency", {
      type: "practice",
      data: {
        id: "practice-idempotency",
        title: "Idempotent Operations",
        description: "Ensure operations can be safely retried without side effects",
        category: "reliability",
        importance: "high",
        implementation: "Use unique identifiers and check for existing results",
        examples: [
          "Check if record exists before creating",
          "Use upsert instead of insert",
          "Track operation IDs",
        ],
        relatedPatterns: ["pattern-retry", "pattern-deduplication"],
      },
    });
  }
  
  /**
   * Process RAG node
   */
  async processRAG(
    state: ConversationState,
    config?: RunnableConfig
  ): Promise<Partial<ConversationState>> {
    const startTime = Date.now();
    
    log.info("🔍 RAG Agent: Retrieving relevant patterns and knowledge", {
      sessionId: state.metadata.sessionId,
      intent: state.intent,
      entities: Object.keys(state.entities || {}),
    });
    
    try {
      // Generate search query from state
      const searchQuery = this.generateSearchQuery(state);
      
      // Retrieve relevant patterns
      const patterns = await this.retrievePatterns(searchQuery, state);
      
      // Retrieve best practices
      const bestPractices = await this.retrieveBestPractices(searchQuery, state);
      
      // Retrieve knowledge articles
      const articles = await this.retrieveArticles(searchQuery, state);
      
      // Generate recommendations based on retrieval
      const recommendations = await this.generateRecommendations(
        patterns,
        bestPractices,
        articles,
        state
      );
      
      // Analyze current workflow for improvements
      const improvements = await this.suggestImprovements(state, patterns, bestPractices);
      
      // Generate insights
      const insights = this.generateInsights(patterns, bestPractices, state);
      
      // Compile RAG result
      const ragResult: RAGResult = {
        patterns,
        bestPractices,
        articles,
        recommendations,
        insights,
        suggestedImprovements: improvements,
      };
      
      // Update state
      const updates: Partial<ConversationState> = {
        activeAgents: [...(state.activeAgents || []), "rag"],
        agentResults: {
          ...state.agentResults,
          rag: {
            result: ragResult,
            timestamp: new Date().toISOString(),
            processingTime: Date.now() - startTime,
          },
        },
        recommendations: [
          ...(state.recommendations || []),
          ...recommendations.map(r => ({ type: "pattern", content: r })),
        ],
      };
      
      // Generate response message
      const responseMessage = this.generateRAGResponse(ragResult);
      updates.messages = [...state.messages, new AIMessage(responseMessage)];
      
      return updates;
    } catch (error) {
      log.error("RAG Agent error", { error });
      
      return {
        errorCount: state.errorCount + 1,
        lastError: error instanceof Error ? error.message : String(error),
        messages: [...state.messages, new AIMessage(`❌ Knowledge retrieval failed: ${error instanceof Error ? error.message : String(error)}`)],
      };
    }
  }
  
  /**
   * Generate search query from state
   */
  private generateSearchQuery(state: ConversationState): string {
    const components: string[] = [];
    
    if (state.intent) {
      components.push(state.intent);
    }
    
    if (state.entities) {
      if (state.entities.workflowType) {
        components.push(state.entities.workflowType);
      }
      if (state.entities.tools?.length > 0) {
        components.push(...state.entities.tools);
      }
      if (state.entities.integrations?.length > 0) {
        components.push(...state.entities.integrations);
      }
    }
    
    if (state.requirements) {
      const reqStrings = Object.values(state.requirements)
        .filter(r => typeof r === 'string')
        .slice(0, 3);
      components.push(...reqStrings);
    }
    
    return components.join(" ");
  }
  
  /**
   * Retrieve relevant patterns
   */
  private async retrievePatterns(
    query: string,
    state: ConversationState
  ): Promise<RetrievedPattern[]> {
    const patterns: RetrievedPattern[] = [];
    
    // In production, this would use vector similarity search
    // For now, we'll do simple keyword matching
    for (const [key, value] of this.knowledgeBase.entries()) {
      if (value.type === "pattern") {
        const pattern = value.data;
        const score = this.calculateSimilarity(query, pattern);
        
        if (score > 0.3) {
          patterns.push({
            ...pattern,
            similarityScore: score,
          });
        }
      }
    }
    
    // Sort by similarity score
    patterns.sort((a, b) => b.similarityScore - a.similarityScore);
    
    return patterns.slice(0, 5); // Top 5 patterns
  }
  
  /**
   * Retrieve best practices
   */
  private async retrieveBestPractices(
    query: string,
    state: ConversationState
  ): Promise<BestPractice[]> {
    const practices: BestPractice[] = [];
    
    for (const [key, value] of this.knowledgeBase.entries()) {
      if (value.type === "practice") {
        const practice = value.data;
        const relevance = this.calculateRelevance(query, practice);
        
        if (relevance > 0.2) {
          practices.push(practice);
        }
      }
    }
    
    // Prioritize critical practices
    practices.sort((a, b) => {
      const importanceOrder = { critical: 4, high: 3, medium: 2, low: 1 };
      return importanceOrder[b.importance] - importanceOrder[a.importance];
    });
    
    return practices.slice(0, 5);
  }
  
  /**
   * Retrieve knowledge articles
   */
  private async retrieveArticles(
    query: string,
    state: ConversationState
  ): Promise<KnowledgeArticle[]> {
    // In production, this would search a knowledge base
    // For now, we'll return mock articles
    return [
      {
        id: "article-1",
        title: "Serverless Workflow Best Practices",
        summary: "Comprehensive guide to building robust serverless workflows",
        content: "Learn how to design, implement, and deploy serverless workflows...",
        tags: ["serverless", "workflow", "best-practices"],
        relevanceScore: 0.8,
        url: "https://docs.example.com/serverless-workflow-best-practices",
      },
      {
        id: "article-2",
        title: "Error Handling in Distributed Systems",
        summary: "Strategies for handling failures in distributed workflows",
        content: "When building distributed systems, error handling becomes...",
        tags: ["error-handling", "distributed", "reliability"],
        relevanceScore: 0.7,
        url: "https://docs.example.com/error-handling",
      },
    ];
  }
  
  /**
   * Generate recommendations
   */
  private async generateRecommendations(
    patterns: RetrievedPattern[],
    practices: BestPractice[],
    articles: KnowledgeArticle[],
    state: ConversationState
  ): Promise<string[]> {
    const recommendations: string[] = [];
    
    // Pattern-based recommendations
    if (patterns.length > 0) {
      const topPattern = patterns[0];
      recommendations.push(
        `Consider using the "${topPattern.name}" pattern for ${topPattern.useCases[0]}`
      );
    }
    
    // Practice-based recommendations
    const criticalPractices = practices.filter(p => p.importance === "critical");
    criticalPractices.forEach(practice => {
      recommendations.push(`Implement ${practice.title}: ${practice.implementation}`);
    });
    
    // Article-based recommendations
    if (articles.length > 0 && articles[0].relevanceScore > 0.7) {
      recommendations.push(`Review: ${articles[0].title} for detailed guidance`);
    }
    
    // State-specific recommendations
    if (state.entities?.tools?.includes("database")) {
      recommendations.push("Implement connection pooling for database operations");
    }
    
    if (state.entities?.frequency === "realtime") {
      recommendations.push("Consider event-driven architecture for real-time processing");
    }
    
    return recommendations;
  }
  
  /**
   * Suggest improvements to current workflow
   */
  private async suggestImprovements(
    state: ConversationState,
    patterns: RetrievedPattern[],
    practices: BestPractice[]
  ): Promise<Array<{ area: string; current: string; suggested: string; rationale: string }>> {
    const improvements: Array<{ area: string; current: string; suggested: string; rationale: string }> = [];
    
    // Check if workflow has error handling
    const currentSpec = state.workflowManagement?.drafts?.[state.workflowManagement.drafts.length - 1]?.specification;
    
    if (currentSpec && !currentSpec.errors) {
      improvements.push({
        area: "Error Handling",
        current: "No error handling defined",
        suggested: "Add error definitions and onErrors handlers",
        rationale: "Improves reliability and debuggability",
      });
    }
    
    if (currentSpec && !currentSpec.retries) {
      improvements.push({
        area: "Retry Policy",
        current: "No retry policy defined",
        suggested: "Add retry configuration with exponential backoff",
        rationale: "Handles transient failures automatically",
      });
    }
    
    // Check for patterns that could be applied
    if (patterns.length > 0 && patterns[0].similarityScore > 0.7) {
      improvements.push({
        area: "Pattern Application",
        current: "Custom implementation",
        suggested: `Apply "${patterns[0].name}" pattern`,
        rationale: patterns[0].benefits[0],
      });
    }
    
    return improvements;
  }
  
  /**
   * Generate insights
   */
  private generateInsights(
    patterns: RetrievedPattern[],
    practices: BestPractice[],
    state: ConversationState
  ): string[] {
    const insights: string[] = [];
    
    // Pattern insights
    if (patterns.length > 2) {
      const categories = new Set(patterns.map(p => p.category));
      insights.push(`Your workflow aligns with ${categories.size} different pattern categories`);
    }
    
    // Complexity insight
    const stateCount = state.workflowManagement?.drafts?.[0]?.specification?.states?.length || 0;
    if (stateCount > 10) {
      insights.push("Consider breaking down complex workflows into smaller, composable sub-workflows");
    }
    
    // Best practice coverage
    const criticalPractices = practices.filter(p => p.importance === "critical");
    if (criticalPractices.length > 0) {
      insights.push(`${criticalPractices.length} critical best practices identified for your use case`);
    }
    
    // Technology-specific insights
    if (state.entities?.tools?.includes("api")) {
      insights.push("API integrations benefit from circuit breaker and retry patterns");
    }
    
    return insights;
  }
  
  /**
   * Calculate similarity score
   */
  private calculateSimilarity(query: string, pattern: any): number {
    const queryTerms = query.toLowerCase().split(/\s+/);
    const patternText = `${pattern.name} ${pattern.description} ${pattern.category} ${pattern.useCases.join(" ")}`.toLowerCase();
    
    let matches = 0;
    queryTerms.forEach(term => {
      if (patternText.includes(term)) {
        matches++;
      }
    });
    
    return matches / queryTerms.length;
  }
  
  /**
   * Calculate relevance score
   */
  private calculateRelevance(query: string, practice: any): number {
    const queryTerms = query.toLowerCase().split(/\s+/);
    const practiceText = `${practice.title} ${practice.description} ${practice.category}`.toLowerCase();
    
    let matches = 0;
    queryTerms.forEach(term => {
      if (practiceText.includes(term)) {
        matches++;
      }
    });
    
    // Boost critical practices
    const importanceBoost = practice.importance === "critical" ? 0.3 : 0;
    
    return Math.min(1, (matches / queryTerms.length) + importanceBoost);
  }
  
  /**
   * Generate RAG response message
   */
  private generateRAGResponse(result: RAGResult): string {
    let response = "🔍 **Knowledge Retrieval Complete**\n\n";
    
    // Patterns section
    if (result.patterns.length > 0) {
      response += "**📚 Relevant Patterns:**\n";
      result.patterns.slice(0, 3).forEach(pattern => {
        response += `• **${pattern.name}** (${(pattern.similarityScore * 100).toFixed(0)}% match)\n`;
        response += `  ${pattern.description}\n`;
        response += `  Use cases: ${pattern.useCases.slice(0, 2).join(", ")}\n`;
      });
      response += "\n";
    }
    
    // Best practices section
    if (result.bestPractices.length > 0) {
      response += "**✅ Best Practices:**\n";
      result.bestPractices.slice(0, 3).forEach(practice => {
        const emoji = practice.importance === "critical" ? "🔴" : practice.importance === "high" ? "🟡" : "🟢";
        response += `${emoji} **${practice.title}**\n`;
        response += `  ${practice.implementation}\n`;
      });
      response += "\n";
    }
    
    // Insights section
    if (result.insights.length > 0) {
      response += "**💡 Insights:**\n";
      result.insights.forEach(insight => {
        response += `• ${insight}\n`;
      });
      response += "\n";
    }
    
    // Improvements section
    if (result.suggestedImprovements.length > 0) {
      response += "**🔧 Suggested Improvements:**\n";
      result.suggestedImprovements.slice(0, 3).forEach(improvement => {
        response += `• **${improvement.area}:**\n`;
        response += `  Current: ${improvement.current}\n`;
        response += `  Suggested: ${improvement.suggested}\n`;
        response += `  Why: ${improvement.rationale}\n`;
      });
      response += "\n";
    }
    
    // Recommendations summary
    if (result.recommendations.length > 0) {
      response += "**🎯 Top Recommendations:**\n";
      result.recommendations.slice(0, 5).forEach(rec => {
        response += `• ${rec}\n`;
      });
      response += "\n";
    }
    
    // Articles
    if (result.articles.length > 0) {
      response += "**📖 Related Documentation:**\n";
      result.articles.slice(0, 2).forEach(article => {
        response += `• [${article.title}](${article.url || "#"})\n`;
        response += `  ${article.summary}\n`;
      });
    }
    
    return response;
  }
}

/**
 * RAG Agent Node for LangGraph integration
 * 
 * This function wraps the RAGAgent class for use as a LangGraph node
 */
export const ragAgentNode = traceable(async function ragAgentNode(
  state: ConversationState,
  config?: RunnableConfig
): Promise<Partial<ConversationState>> {
  const agent = new RAGAgent();
  return agent.processRAG(state, config);
}, {
  name: "rag_agent_node",
  run_type: "retriever",
  tags: ["rag", "knowledge", "retrieval"],
})