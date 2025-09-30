/**
 * Token Counter Utility
 * Handles token counting for different LLM providers
 */

import log from "encore.dev/log";

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface TokenEstimate {
  tokens: number;
  provider: 'anthropic' | 'openai';
}

export class TokenCounter {
  /**
   * Estimate tokens for text using a simple heuristic
   * This is a rough approximation - in production you'd use tiktoken for OpenAI
   * and Anthropic's tokenizer for Claude
   */
  static estimateTokens(text: string, provider: 'anthropic' | 'openai' = 'anthropic'): TokenEstimate {
    if (!text) return { tokens: 0, provider };

    // Rough approximation: 1 token ≈ 4 characters for English text
    // Different providers have different tokenization, but this is close enough for estimates
    let tokens: number;
    
    if (provider === 'openai') {
      // GPT models tend to be slightly more efficient
      tokens = Math.ceil(text.length / 3.5);
    } else {
      // Claude tokenization
      tokens = Math.ceil(text.length / 4);
    }

    // Account for special tokens and overhead
    tokens += Math.ceil(tokens * 0.05);

    return { tokens, provider };
  }

  /**
   * Estimate tokens for a conversation history
   */
  static estimateConversationTokens(
    messages: Array<{ role: string; content: string }>,
    provider: 'anthropic' | 'openai' = 'anthropic'
  ): TokenEstimate {
    const totalText = messages
      .map(msg => `${msg.role}: ${msg.content}`)
      .join('\n\n');
    
    const baseEstimate = this.estimateTokens(totalText, provider);
    
    // Add overhead for message formatting and system instructions
    const overhead = messages.length * 10 + 50; // Rough overhead estimate
    
    return {
      tokens: baseEstimate.tokens + overhead,
      provider
    };
  }

  /**
   * Check if content fits within token limits
   */
  static fitsWithinLimit(
    content: string,
    maxTokens: number,
    provider: 'anthropic' | 'openai' = 'anthropic'
  ): boolean {
    const estimate = this.estimateTokens(content, provider);
    return estimate.tokens <= maxTokens;
  }

  /**
   * Truncate text to fit within token limit
   */
  static truncateToTokenLimit(
    text: string,
    maxTokens: number,
    provider: 'anthropic' | 'openai' = 'anthropic'
  ): string {
    if (!text) return text;

    const estimate = this.estimateTokens(text, provider);
    if (estimate.tokens <= maxTokens) return text;

    // Rough ratio to determine how much text to keep
    const ratio = maxTokens / estimate.tokens;
    const targetLength = Math.floor(text.length * ratio * 0.9); // 10% buffer

    // Try to truncate at sentence boundaries
    const truncated = text.substring(0, targetLength);
    const lastSentence = truncated.lastIndexOf('.');
    const lastNewline = truncated.lastIndexOf('\n');
    
    const cutPoint = Math.max(lastSentence, lastNewline);
    if (cutPoint > targetLength * 0.8) {
      return text.substring(0, cutPoint + 1);
    }

    // Fallback to simple truncation
    return truncated + '...';
  }

  /**
   * Optimize conversation history to fit within limits
   */
  static optimizeConversationHistory(
    messages: Array<{ role: string; content: string; timestamp?: string }>,
    maxTokens: number,
    provider: 'anthropic' | 'openai' = 'anthropic'
  ): Array<{ role: string; content: string; timestamp?: string }> {
    if (messages.length === 0) return messages;

    let currentEstimate = this.estimateConversationTokens(messages, provider);
    
    if (currentEstimate.tokens <= maxTokens) {
      return messages;
    }

    log.info("Optimizing conversation history", {
      originalTokens: currentEstimate.tokens,
      maxTokens,
      messageCount: messages.length
    });

    // Strategy 1: Remove oldest messages, but keep the most recent
    let optimizedMessages = [...messages];
    const keepRecent = Math.min(5, messages.length); // Always keep last 5 messages
    
    while (optimizedMessages.length > keepRecent) {
      // Remove from the beginning (oldest messages)
      optimizedMessages = [
        optimizedMessages[0], // Keep the first message (usually system/context)
        ...optimizedMessages.slice(2) // Remove the second oldest
      ];

      currentEstimate = this.estimateConversationTokens(optimizedMessages, provider);
      if (currentEstimate.tokens <= maxTokens) {
        break;
      }
    }

    // Strategy 2: If still too long, truncate individual messages
    if (currentEstimate.tokens > maxTokens) {
      const tokensPerMessage = Math.floor(maxTokens / optimizedMessages.length);
      
      optimizedMessages = optimizedMessages.map(msg => ({
        ...msg,
        content: this.truncateToTokenLimit(msg.content, tokensPerMessage, provider)
      }));
    }

    const finalEstimate = this.estimateConversationTokens(optimizedMessages, provider);
    
    log.info("Conversation history optimized", {
      originalTokens: currentEstimate.tokens,
      finalTokens: finalEstimate.tokens,
      originalMessages: messages.length,
      finalMessages: optimizedMessages.length
    });

    return optimizedMessages;
  }

  /**
   * Calculate cost estimate based on token usage
   */
  static estimateCost(
    usage: TokenUsage,
    provider: 'anthropic' | 'openai',
    model: string
  ): number {
    // Rough cost estimates (as of 2024) - these should be updated regularly
    const pricing = {
      anthropic: {
        'claude-3-5-sonnet-20241022': { input: 0.003, output: 0.015 },
        'claude-3-opus-20240229': { input: 0.015, output: 0.075 },
        'claude-3-haiku-20240307': { input: 0.00025, output: 0.00125 },
      },
      openai: {
        'gpt-4-1106-preview': { input: 0.01, output: 0.03 },
        'gpt-4': { input: 0.03, output: 0.06 },
        'gpt-3.5-turbo': { input: 0.001, output: 0.002 },
      }
    };

    const modelPricing = pricing[provider]?.[model as keyof typeof pricing[typeof provider]];
    if (!modelPricing) {
      log.warn("Unknown model for cost calculation", { provider, model });
      return 0;
    }

    const inputCost = (usage.inputTokens / 1000) * modelPricing.input;
    const outputCost = (usage.outputTokens / 1000) * modelPricing.output;

    return inputCost + outputCost;
  }
}