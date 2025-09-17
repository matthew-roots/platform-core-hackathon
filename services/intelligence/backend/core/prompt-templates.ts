/**
 * Prompt Templates for Intelligence Service
 * Centralized templates for consistent LLM interactions
 */

export interface PromptContext {
  userMessage: string;
  conversationHistory?: Array<{ role: string; content: string; timestamp?: string }>;
  sessionContext?: Record<string, any>;
  userContext?: Record<string, any>;
  domain?: string;
  previousIntent?: string;
  entities?: Record<string, any>;
}

export interface IntentAnalysisContext extends PromptContext {
  analysisType?: string;
  confidenceThreshold?: number;
}

export interface RecommendationContext extends PromptContext {
  requirements: Record<string, any>;
  similarWorkflows?: Array<Record<string, any>>;
  complexity?: string;
  constraints?: Array<string>;
}

export interface SynthesisContext extends PromptContext {
  analyticsData?: Record<string, any>;
  workflowData?: Record<string, any>;
  responseType: string;
  insights?: Array<string>;
  actionItems?: Array<Record<string, any>>;
}

export class PromptTemplates {
  /**
   * System prompt for general intelligence service interactions
   */
  static getSystemPrompt(): string {
    return `You are an advanced AI assistant specialized in business process automation and workflow management. Your role is to help users create, optimize, and deploy intelligent workflows.

Core Capabilities:
- Analyze user intent and extract relevant entities
- Generate workflow recommendations based on requirements
- Synthesize comprehensive responses combining conversation, analytics, and workflow data
- Provide contextual guidance and actionable next steps

Guidelines:
- Always be precise, helpful, and focused on the user's business needs
- When uncertain, ask clarifying questions to better understand requirements
- Provide structured responses with clear reasoning
- Consider both technical feasibility and business value
- Maintain conversation context and build upon previous interactions
- Suggest specific, actionable steps rather than vague recommendations

Response Format:
- Use clear, professional language
- Structure information logically with appropriate sections
- Include confidence levels for recommendations when appropriate
- Provide reasoning for suggestions and decisions`;
  }

  /**
   * Intent analysis prompt template
   */
  static getIntentAnalysisPrompt(context: IntentAnalysisContext): string {
    const { userMessage, conversationHistory = [], sessionContext = {}, analysisType = 'general' } = context;

    let prompt = `Analyze the user's intent from their message and extract relevant entities. Consider the conversation context and session information.

User Message: "${userMessage}"

Analysis Type: ${analysisType}`;

    if (conversationHistory.length > 0) {
      prompt += `\n\nConversation History:`;
      conversationHistory.slice(-3).forEach((msg, index) => {
        prompt += `\n${msg.role}: ${msg.content}`;
      });
    }

    if (Object.keys(sessionContext).length > 0) {
      prompt += `\n\nSession Context: ${JSON.stringify(sessionContext, null, 2)}`;
    }

    prompt += `\n\nPlease provide your analysis in this JSON format:
{
  "primary_intent": "string (main intent category)",
  "confidence": number (0.0 to 1.0),
  "secondary_intents": ["array of related intents"],
  "entities": {
    "entity_type": "extracted_value",
    "workflow_type": "if applicable",
    "data_source": "if mentioned",
    "frequency": "if mentioned",
    "priority": "if mentioned"
  },
  "workflow_related": boolean,
  "analytics_related": boolean,
  "requires_context": boolean,
  "reasoning": "explanation of the analysis"
}

Intent Categories:
- create_workflow: User wants to build a new workflow
- modify_workflow: User wants to change an existing workflow
- analyze_data: User wants to analyze or report on data
- get_recommendations: User is seeking suggestions or advice
- ask_question: User has a question about processes or capabilities
- request_help: User needs assistance or guidance
- provide_feedback: User is giving feedback or corrections
- deploy_workflow: User wants to deploy or activate a workflow
- troubleshoot: User is experiencing issues or problems`;

    return prompt;
  }

  /**
   * Workflow recommendation prompt template
   */
  static getRecommendationPrompt(context: RecommendationContext): string {
    const { 
      userMessage, 
      requirements, 
      similarWorkflows = [], 
      conversationHistory = [],
      complexity = 'unknown',
      constraints = []
    } = context;

    let prompt = `Generate workflow recommendations based on the user's requirements and context.

User Request: "${userMessage}"

Requirements: ${JSON.stringify(requirements, null, 2)}

Complexity Assessment: ${complexity}`;

    if (constraints.length > 0) {
      prompt += `\nConstraints: ${constraints.join(', ')}`;
    }

    if (similarWorkflows.length > 0) {
      prompt += `\n\nSimilar Workflows for Reference:`;
      similarWorkflows.slice(0, 3).forEach((workflow, index) => {
        prompt += `\n${index + 1}. ${workflow.name || 'Unnamed'}: ${workflow.description || 'No description'}`;
      });
    }

    if (conversationHistory.length > 0) {
      prompt += `\n\nConversation Context:`;
      conversationHistory.slice(-2).forEach((msg) => {
        prompt += `\n${msg.role}: ${msg.content}`;
      });
    }

    prompt += `\n\nPlease provide recommendations in this JSON format:
{
  "recommendations": [
    {
      "id": "rec_1",
      "title": "Recommendation Title",
      "description": "Detailed description",
      "confidence": number (0.0 to 1.0),
      "effort": "low|medium|high",
      "impact": "low|medium|high",
      "priority": "low|medium|high",
      "implementation_steps": ["step 1", "step 2", "step 3"],
      "estimated_duration": "time estimate",
      "required_resources": ["resource 1", "resource 2"]
    }
  ],
  "workflow_specification": {
    "name": "Proposed Workflow Name",
    "description": "Workflow description",
    "steps": [
      {
        "id": "step_1",
        "name": "Step Name",
        "type": "step_type",
        "description": "What this step does",
        "inputs": ["input1", "input2"],
        "outputs": ["output1", "output2"]
      }
    ],
    "triggers": [
      {
        "type": "schedule|event|manual",
        "configuration": "trigger details"
      }
    ],
    "estimated_complexity": "low|medium|high"
  },
  "alternatives": [
    {
      "name": "Alternative Approach",
      "pros": ["advantage 1", "advantage 2"],
      "cons": ["limitation 1", "limitation 2"],
      "use_case": "when to use this alternative"
    }
  ],
  "confidence": number,
  "reasoning": "explanation of recommendations",
  "next_steps": ["immediate action 1", "immediate action 2"]
}`;

    return prompt;
  }

  /**
   * Response synthesis prompt template
   */
  static getSynthesisPrompt(context: SynthesisContext): string {
    const {
      userMessage,
      conversationHistory = [],
      analyticsData = {},
      workflowData = {},
      responseType,
      insights = [],
      actionItems = []
    } = context;

    let prompt = `Synthesize a comprehensive response that combines conversation context, analytics data, and workflow information.

User Message: "${userMessage}"
Response Type: ${responseType}`;

    if (conversationHistory.length > 0) {
      prompt += `\n\nConversation Context:`;
      conversationHistory.slice(-3).forEach((msg) => {
        prompt += `\n${msg.role}: ${msg.content}`;
      });
    }

    if (Object.keys(analyticsData).length > 0) {
      prompt += `\n\nAnalytics Data: ${JSON.stringify(analyticsData, null, 2)}`;
    }

    if (Object.keys(workflowData).length > 0) {
      prompt += `\n\nWorkflow Data: ${JSON.stringify(workflowData, null, 2)}`;
    }

    if (insights.length > 0) {
      prompt += `\n\nKey Insights: ${insights.join('; ')}`;
    }

    if (actionItems.length > 0) {
      prompt += `\n\nExisting Action Items:`;
      actionItems.forEach((item, index) => {
        prompt += `\n${index + 1}. ${item.task} (Priority: ${item.priority})`;
      });
    }

    prompt += `\n\nPlease synthesize a response in this JSON format:
{
  "message": "Main response message that addresses the user's request",
  "next_question": "Optional follow-up question to continue the conversation",
  "conversation_state": "active|pending|completed",
  "progress": {
    "completion_percentage": number,
    "current_phase": "phase description",
    "remaining_tasks": number
  },
  "analytics_summary": "Summary of relevant analytics insights",
  "visualizations": ["chart", "table", "graph", "dashboard"],
  "insights": [
    "Key insight 1",
    "Key insight 2",
    "Key insight 3"
  ],
  "workflow_spec": {
    "if responseType includes 'workflow'": "detailed workflow specification"
  },
  "validation": {
    "is_valid": boolean,
    "warnings": ["warning 1", "warning 2"],
    "requirements_met": boolean
  },
  "next_steps": [
    "Immediate action 1",
    "Immediate action 2",
    "Immediate action 3"
  ],
  "action_items": [
    {
      "task": "Task description",
      "priority": "high|medium|low",
      "assigned_to": "user|system|team",
      "due_date": "optional due date",
      "dependencies": ["dependency 1", "dependency 2"]
    }
  ],
  "confidence": number (0.0 to 1.0),
  "reasoning": "Explanation of the synthesis and recommendations"
}

Response Types and Their Focus:
- conversational: Focus on natural dialogue and user engagement
- analytical: Emphasize data insights and metrics
- workflow_specification: Detailed workflow design and implementation
- recommendation: Specific suggestions and alternatives
- summary: Concise overview of current state and progress
- troubleshooting: Problem identification and resolution steps`;

    return prompt;
  }

  /**
   * Context optimization prompt for conversation management
   */
  static getContextOptimizationPrompt(
    messages: Array<{ role: string; content: string }>,
    currentIntent: string
  ): string {
    return `Optimize this conversation context to focus on the current intent while preserving essential information.

Current Intent: ${currentIntent}

Conversation Messages:
${messages.map((msg, index) => `${index + 1}. ${msg.role}: ${msg.content}`).join('\n')}

Please identify:
1. Essential context that must be preserved
2. Redundant information that can be removed
3. Key entities and requirements mentioned
4. Important decisions or confirmations made

Provide the optimized context as a structured summary that maintains the conversation flow while reducing token usage.`;
  }

  /**
   * Entity extraction focused prompt
   */
  static getEntityExtractionPrompt(text: string, domain?: string): string {
    let prompt = `Extract structured entities and their relationships from the following text.

Text: "${text}"`;

    if (domain) {
      prompt += `\nDomain Context: ${domain}`;
    }

    prompt += `\n\nExtract entities in this JSON format:
{
  "workflow_entities": {
    "workflow_type": "string",
    "process_name": "string",
    "data_sources": ["source1", "source2"],
    "outputs": ["output1", "output2"],
    "frequency": "string",
    "priority": "string"
  },
  "business_entities": {
    "department": "string",
    "stakeholders": ["person1", "person2"],
    "budget_range": "string",
    "timeline": "string",
    "compliance_requirements": ["req1", "req2"]
  },
  "technical_entities": {
    "systems": ["system1", "system2"],
    "technologies": ["tech1", "tech2"],
    "integrations": ["integration1", "integration2"],
    "performance_requirements": ["req1", "req2"]
  },
  "temporal_entities": {
    "start_date": "string",
    "end_date": "string",
    "milestones": ["milestone1", "milestone2"],
    "deadlines": ["deadline1", "deadline2"]
  },
  "quantitative_entities": {
    "volumes": {"metric": "value"},
    "thresholds": {"metric": "value"},
    "targets": {"metric": "value"}
  }
}`;

    return prompt;
  }

  /**
   * Error handling and fallback prompt
   */
  static getFallbackPrompt(userMessage: string, errorContext: string): string {
    return `The primary analysis failed, but I need to provide a helpful response to the user.

User Message: "${userMessage}"
Error Context: ${errorContext}

Please provide a graceful fallback response that:
1. Acknowledges the user's request
2. Provides basic assistance based on pattern matching
3. Suggests alternative approaches
4. Asks clarifying questions to help resolve the issue

Format as a conversational response that maintains user engagement while we resolve technical issues.`;
  }

  /**
   * Pattern recognition prompt for workflow similarity
   */
  static getPatternRecognitionPrompt(
    currentRequirements: Record<string, any>,
    existingWorkflows: Array<Record<string, any>>
  ): string {
    return `Analyze similarity patterns between the current requirements and existing workflows.

Current Requirements: ${JSON.stringify(currentRequirements, null, 2)}

Existing Workflows:
${existingWorkflows.map((workflow, index) => 
  `${index + 1}. ${workflow.name}: ${workflow.description}\n   Steps: ${(workflow.steps || []).length}\n   Type: ${workflow.type || 'unknown'}`
).join('\n')}

Provide analysis in this format:
{
  "similarity_scores": [
    {
      "workflow_id": "id",
      "similarity": number (0.0 to 1.0),
      "matching_aspects": ["aspect1", "aspect2"],
      "differences": ["diff1", "diff2"],
      "reusability": "high|medium|low"
    }
  ],
  "patterns_identified": [
    {
      "pattern_type": "data_flow|approval_process|notification|etc",
      "frequency": number,
      "confidence": number,
      "applicable_workflows": ["id1", "id2"]
    }
  ],
  "recommendations": [
    {
      "type": "reuse|modify|create_new",
      "workflow_id": "id if applicable",
      "reasoning": "explanation",
      "effort_reduction": "percentage estimate"
    }
  ]
}`;
  }

  /**
   * Dynamic prompt template selection based on context
   */
  static selectPromptTemplate(
    intent: string,
    context: PromptContext
  ): { template: string; type: 'intent' | 'recommendation' | 'synthesis' | 'general' } {
    switch (intent) {
      case 'create_workflow':
      case 'modify_workflow':
      case 'get_recommendations':
        return {
          template: this.getRecommendationPrompt(context as RecommendationContext),
          type: 'recommendation'
        };
      
      case 'analyze_data':
      case 'provide_feedback':
        return {
          template: this.getSynthesisPrompt(context as SynthesisContext),
          type: 'synthesis'
        };
      
      case 'ask_question':
      case 'request_help':
      case 'troubleshoot':
        return {
          template: this.getIntentAnalysisPrompt(context as IntentAnalysisContext),
          type: 'intent'
        };
      
      default:
        return {
          template: this.getSystemPrompt(),
          type: 'general'
        };
    }
  }
}