/**
 * Advanced TypeScript WebSocket Client for Encore.ts Streaming
 * Proper implementation following Encore streaming protocol
 */

import WebSocket from 'ws';
import type { ProcessRequestDto, ProcessStreamChunkDto } from './backend/dto';

interface StreamingClientConfig {
  apiKey: string;
  baseUrl: string;
  timeout?: number;
  retries?: number;
}

interface StreamingOptions {
  onChunk?: (chunk: ProcessStreamChunkDto) => void;
  onComplete?: (finalChunk: ProcessStreamChunkDto) => void;
  onError?: (error: Error) => void;
  onConnect?: () => void;
}

class EncoreStreamingClient {
  private config: Required<StreamingClientConfig>;

  constructor(config: StreamingClientConfig) {
    this.config = {
      timeout: 30000,
      retries: 3,
      ...config
    };
  }

  /**
   * Connect to streaming endpoint using proper Encore protocol
   */
  async streamProcessRequest(
    request: ProcessRequestDto,
    options: StreamingOptions = {}
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const endpoint = '/intelligence/process/stream';
      
      // Method 1: Query parameters approach (most reliable for Encore)
      const queryParams = new URLSearchParams();
      Object.entries(request).forEach(([key, value]) => {
        if (value !== undefined) {
          queryParams.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
        }
      });
      
      const wsUrl = `${this.config.baseUrl}${endpoint}?${queryParams.toString()}`;
      
      console.log('🔌 Connecting to:', wsUrl);
      
      const ws = new WebSocket(wsUrl, {
        headers: {
          'X-API-Key': this.config.apiKey,
          'Content-Type': 'application/json',
        },
        handshakeTimeout: this.config.timeout,
      });

      let chunks: ProcessStreamChunkDto[] = [];
      let connectionTimeout: NodeJS.Timeout;

      // Set connection timeout
      connectionTimeout = setTimeout(() => {
        ws.close();
        reject(new Error('Connection timeout'));
      }, this.config.timeout);

      ws.on('open', () => {
        clearTimeout(connectionTimeout);
        console.log('✅ WebSocket connected');
        options.onConnect?.();
      });

      ws.on('message', (data: Buffer) => {
        try {
          const chunk: ProcessStreamChunkDto = JSON.parse(data.toString());
          chunks.push(chunk);
          
          console.log('📦 Chunk received:', {
            delta: chunk.delta?.substring(0, 100) + (chunk.delta?.length > 100 ? '...' : ''),
            finished: chunk.finished,
            action: chunk.action,
            confidence: chunk.conversation_context?.confidence
          });

          // Call chunk handler
          options.onChunk?.(chunk);

          // Check if streaming is complete
          if (chunk.finished) {
            options.onComplete?.(chunk);
            ws.close();
            resolve();
          }
        } catch (error) {
          const parseError = new Error(`Failed to parse chunk: ${error.message}`);
          options.onError?.(parseError);
          reject(parseError);
        }
      });

      ws.on('close', (code, reason) => {
        clearTimeout(connectionTimeout);
        console.log(`🔌 Connection closed: ${code} - ${reason?.toString() || 'No reason'}`);
        
        if (code !== 1000 && !chunks.some(c => c.finished)) {
          reject(new Error(`Connection closed unexpectedly: ${code}`));
        }
      });

      ws.on('error', (error) => {
        clearTimeout(connectionTimeout);
        console.error('❌ WebSocket error:', error.message);
        
        // Enhanced error handling
        if (error.message.includes('401')) {
          reject(new Error('Authentication failed. Check API key.'));
        } else if (error.message.includes('403')) {
          reject(new Error('Access denied. Check tenant permissions.'));
        } else if (error.message.includes('404')) {
          reject(new Error('Endpoint not found. Verify the streaming endpoint path.'));
        } else if (error.message.includes('400')) {
          reject(new Error('Bad request. Check handshake data format.'));
        } else {
          options.onError?.(error);
          reject(error);
        }
      });
    });
  }

  /**
   * Alternative method using HTTP POST with streaming response
   * Use this if WebSocket handshake fails
   */
  async streamViaHttp(
    request: ProcessRequestDto,
    options: StreamingOptions = {}
  ): Promise<void> {
    try {
      const response = await fetch(`${this.config.baseUrl.replace('ws://', 'http://')}/intelligence/process/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': this.config.apiKey,
          'Accept': 'text/plain',
        },
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      if (!response.body) {
        throw new Error('No response body received');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      options.onConnect?.();

      while (true) {
        const { done, value } = await reader.read();
        
        if (done) break;

        const chunkText = decoder.decode(value);
        
        try {
          // Parse potential JSON chunks (line-delimited)
          const lines = chunkText.split('\n').filter(line => line.trim());
          
          for (const line of lines) {
            if (line.trim()) {
              const chunk: ProcessStreamChunkDto = JSON.parse(line);
              options.onChunk?.(chunk);
              
              if (chunk.finished) {
                options.onComplete?.(chunk);
                return;
              }
            }
          }
        } catch (parseError) {
          // If not JSON, treat as raw text
          console.log('📄 Raw chunk:', chunkText);
        }
      }
    } catch (error) {
      options.onError?.(error as Error);
      throw error;
    }
  }
}

// Example usage function
async function main() {
  const client = new EncoreStreamingClient({
    apiKey: 'bub5cX4LsAkH8e79DuHCdnJRehCxTU2H1gnUEnCiKo0',
    baseUrl: 'ws://127.0.0.1:4000',
    timeout: 60000, // 1 minute
  });

  const request: ProcessRequestDto = {
    session_id: `ts-session-${Date.now()}`,
    tenant_id: '00000000-c7aa-44d4-be0c-7481f8bebb74',
    user_id: '00000000-0000-4000-8000-000000000000',
    message: 'Can you help me create a data processing workflow with error handling?',
    conversation_step: 'initial',
    context: {
      source: 'typescript-client',
      timestamp: new Date().toISOString(),
      preferences: {
        detailed_explanations: true,
        include_code_examples: true
      }
    }
  };

  let fullContent = '';

  try {
    console.log('🚀 Starting streaming request...\n');
    
    await client.streamProcessRequest(request, {
      onConnect: () => {
        console.log('🎉 Connected to streaming endpoint');
      },
      
      onChunk: (chunk) => {
        if (chunk.delta) {
          fullContent += chunk.delta;
          process.stdout.write(chunk.delta);
        }
        
        if (chunk.action) {
          console.log(`\n🎯 Action: ${chunk.action}`);
        }
        
        if (chunk.conversation_context?.confidence) {
          console.log(`📊 Confidence: ${chunk.conversation_context.confidence}`);
        }
      },
      
      onComplete: (finalChunk) => {
        console.log('\n\n✅ Streaming completed!');
        console.log('📋 Summary:');
        console.log(`- Action: ${finalChunk.action}`);
        console.log(`- Ready to deploy: ${finalChunk.ready_to_deploy}`);
        console.log(`- Processing time: ${finalChunk.processingTime}ms`);
        console.log(`- Total content length: ${fullContent.length} characters`);
      },
      
      onError: (error) => {
        console.error('❌ Streaming error:', error.message);
      }
    });
    
  } catch (error) {
    console.error('❌ Failed to stream:', error.message);
    
    // Fallback to HTTP
    console.log('\n🔄 Trying HTTP fallback...');
    try {
      await client.streamViaHttp(request, {
        onChunk: (chunk) => console.log('📦 HTTP chunk:', chunk),
        onComplete: (chunk) => console.log('✅ HTTP streaming completed:', chunk)
      });
    } catch (httpError) {
      console.error('❌ HTTP fallback also failed:', httpError.message);
    }
  }
}

// Run if this file is executed directly
if (require.main === module) {
  main().catch(console.error);
}

export { EncoreStreamingClient, StreamingClientConfig, StreamingOptions };