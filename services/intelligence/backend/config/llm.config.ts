/**
 * LLM Configuration
 * Centralized configuration for all LLM providers and settings
 */

import { secret } from "encore.dev/config";
import log from "encore.dev/log";

export interface LLMConfig {
  anthropic: {
    apiKey: string;
    model: string;
    maxTokens: number;
    temperature: number;
    topP: number;
    timeout: number;
    retries: number;
  };
  openai: {
    apiKey: string;
    model: string;
    maxTokens: number;
    temperature: number;
    topP: number;
    timeout: number;
    retries: number;
    // Azure OpenAI specific settings
    baseURL?: string;
    apiVersion?: string;
    organization?: string;
    apiType?: 'azure' | 'openai';
    deploymentName?: string;
    endpoint?: string;
    azureOpenaiApiKey?: string;
  };
  streaming: {
    enabled: boolean;
    bufferSize: number;
    flushInterval: number;
  };
  tokenLimits: {
    maxContextTokens: number;
    maxResponseTokens: number;
    reserveTokens: number;
  };
  cache: {
    enabled: boolean;
    ttl: number;
    maxSize: number;
  };
  fallback: {
    enabled: boolean;
    primaryProvider: 'anthropic' | 'openai';
    fallbackProvider: 'anthropic' | 'openai';
  };
}

// LLM secrets (optional - will provide fallback if not available)
const anthropicApiKey = secret("ANTHROPIC_API_KEY");
const openaiApiKey = secret("OPENAI_API_KEY");
const azureOpenaiApiKey = secret("AZURE_OPENAI_API_KEY");
const openaiApiBase = secret("OPENAI_API_BASE");
const openaiApiType = secret("OPENAI_API_TYPE");
const openaiApiVersion = secret("OPENAI_API_VERSION");
const openaiOrganization = secret("OPENAI_ORGANIZATION");
const openaiDeploymentName = secret("OPENAI_DEPLOYMENT_NAME");
const azureOpenaiEndpoint = secret("AZURE_OPENAI_ENDPOINT");

export function getLLMConfig(): LLMConfig {
  // Helper function to safely get secrets
  const getSecret = (secretFn: () => string, fallback: string = ''): string => {
    try {
      return secretFn() || fallback;
    } catch (error) {
      log.debug('Secret not available, using fallback', { error: error instanceof Error ? error.message : String(error) });
      return fallback;
    }
  };

  return {
    anthropic: {
      apiKey: getSecret(anthropicApiKey, ''),
      model: process.env.ANTHROPIC_MODEL || 'claude-3-5-sonnet-20241022',
      maxTokens: parseInt(process.env.ANTHROPIC_MAX_TOKENS || '12000'), // Increased default for proper context preservation
      temperature: parseFloat(process.env.ANTHROPIC_TEMPERATURE || '0.7'),
      topP: parseFloat(process.env.ANTHROPIC_TOP_P || '1.0'),
      timeout: parseInt(process.env.ANTHROPIC_TIMEOUT || '30000'),
      retries: parseInt(process.env.ANTHROPIC_RETRIES || '3'),
    },
    openai: {
      apiKey: getSecret(openaiApiKey, ''),
      model: process.env.OPENAI_MODEL || 'gpt-4.1',
      maxTokens: parseInt(process.env.OPENAI_MAX_TOKENS || '12000'), // Increased default for proper context preservation
      temperature: parseFloat(process.env.OPENAI_TEMPERATURE || '0.7'),
      topP: parseFloat(process.env.OPENAI_TOP_P || '1.0'),
      timeout: parseInt(process.env.OPENAI_TIMEOUT || '30000'),
      retries: parseInt(process.env.OPENAI_RETRIES || '3'),
      // Azure OpenAI specific settings
      baseURL: getSecret(openaiApiBase, undefined),
      apiVersion: getSecret(openaiApiVersion, '2024-12-01-preview'),
      organization: getSecret(openaiOrganization, undefined),
      apiType: (getSecret(openaiApiType, 'azure') as 'azure' | 'openai'),
      deploymentName: getSecret(openaiDeploymentName, 'gpt-4.1'),
      endpoint: getSecret(azureOpenaiEndpoint, 'https://rooduscoai.openai.azure.com/'),
      azureOpenaiApiKey: getSecret(azureOpenaiApiKey, ''),
    },
    streaming: {
      enabled: process.env.LLM_STREAMING_ENABLED !== 'false',
      bufferSize: parseInt(process.env.LLM_STREAMING_BUFFER_SIZE || '1024'),
      flushInterval: parseInt(process.env.LLM_STREAMING_FLUSH_INTERVAL || '100'),
    },
    tokenLimits: {
      maxContextTokens: parseInt(process.env.MAX_CONTEXT_TOKENS || '100000'),
      maxResponseTokens: parseInt(process.env.MAX_RESPONSE_TOKENS || '4096'),
      reserveTokens: parseInt(process.env.RESERVE_TOKENS || '1000'),
    },
    cache: {
      enabled: process.env.LLM_CACHE_ENABLED !== 'false',
      ttl: parseInt(process.env.LLM_CACHE_TTL || '3600'),
      maxSize: parseInt(process.env.LLM_CACHE_MAX_SIZE || '1000'),
    },
    fallback: {
      enabled: process.env.LLM_FALLBACK_ENABLED !== 'false',
      primaryProvider: (process.env.PRIMARY_LLM_PROVIDER as 'anthropic' | 'openai') || 'openai',
      fallbackProvider: (process.env.FALLBACK_LLM_PROVIDER as 'anthropic' | 'openai') || 'anthropic',
    },
  };
}

export const LLM_ERRORS = {
  API_KEY_MISSING: 'LLM_API_KEY_MISSING',
  RATE_LIMIT: 'LLM_RATE_LIMIT',
  TIMEOUT: 'LLM_TIMEOUT',
  INVALID_REQUEST: 'LLM_INVALID_REQUEST',
  CONTEXT_LENGTH_EXCEEDED: 'LLM_CONTEXT_LENGTH_EXCEEDED',
  PROVIDER_ERROR: 'LLM_PROVIDER_ERROR',
  FALLBACK_FAILED: 'LLM_FALLBACK_FAILED',
  CACHE_ERROR: 'LLM_CACHE_ERROR',
} as const;

export type LLMErrorType = typeof LLM_ERRORS[keyof typeof LLM_ERRORS];

export class LLMError extends Error {
  constructor(
    public type: LLMErrorType,
    message: string,
    public provider?: string,
    public retryable: boolean = true,
    public originalError?: Error
  ) {
    super(message);
    this.name = 'LLMError';
  }
}
