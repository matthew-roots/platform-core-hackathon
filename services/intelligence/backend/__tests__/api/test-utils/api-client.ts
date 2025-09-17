/**
 * API Test Client
 * Helper functions for making API calls in tests
 */

import type { 
  ProcessRequestDto, 
  ProcessResponseDto,
  SessionInfoResponseDto
} from '@/dto';

// Mock API client that simulates HTTP calls to the Encore service
export class MockIntelligenceAPIClient {
  private baseUrl: string;
  private authHeaders: Record<string, string>;

  constructor(baseUrl = 'http://localhost:4000', apiKey = 'test-api-key') {
    this.baseUrl = baseUrl;
    this.authHeaders = {
      'Content-Type': 'application/json',
      'X-API-Key': apiKey
    };
  }

  async processRequest(request: ProcessRequestDto): Promise<ProcessResponseDto> {
    // In real tests, this would make an actual HTTP request
    // For now, we'll simulate the API call
    const response = await this.mockRequest<ProcessResponseDto>('POST', '/intelligence/process', request);
    return response;
  }

  async processStreamingRequest(request: ProcessRequestDto): Promise<AsyncIterableIterator<any>> {
    // Mock streaming response
    return this.mockStreamingRequest('POST', '/intelligence/process/stream', request);
  }

  async getSessionInfo(sessionId: string): Promise<SessionInfoResponseDto> {
    const response = await this.mockRequest<SessionInfoResponseDto>('GET', `/intelligence/session/${sessionId}`);
    return response;
  }

  async clearSession(sessionId: string): Promise<{ success: boolean; message: string }> {
    const response = await this.mockRequest<{ success: boolean; message: string }>('DELETE', `/intelligence/session/${sessionId}`);
    return response;
  }

  async updateSessionContext(sessionId: string, context: Record<string, any>): Promise<SessionInfoResponseDto> {
    const response = await this.mockRequest<SessionInfoResponseDto>('PATCH', `/intelligence/session/${sessionId}`, { context });
    return response;
  }

  async listUserSessions(params?: { limit?: number; status?: string }): Promise<{
    sessions: SessionInfoResponseDto[];
    total_count: number;
    active_count: number;
  }> {
    const queryString = params ? `?${new URLSearchParams(params as any).toString()}` : '';
    const response = await this.mockRequest<{
      sessions: SessionInfoResponseDto[];
      total_count: number;
      active_count: number;
    }>('GET', `/intelligence/sessions${queryString}`);
    return response;
  }

  async healthCheck(): Promise<{
    healthy: boolean;
    status: string;
    checks: Record<string, any>;
    uptime: number;
    version: string;
    timestamp: string;
  }> {
    const response = await this.mockRequest<{
      healthy: boolean;
      status: string;
      checks: Record<string, any>;
      uptime: number;
      version: string;
      timestamp: string;
    }>('GET', '/intelligence/health');
    return response;
  }

  private async mockRequest<T>(method: string, path: string, body?: any): Promise<T> {
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 10));
    
    // For testing purposes, we'll return mock data based on the endpoint
    // In a real implementation, this would make actual HTTP requests
    if (path === '/intelligence/health') {
      return {
        healthy: true,
        status: 'healthy',
        checks: {
          service: true,
          dependencies: {
            redis: true,
            llm_backend: true
          }
        },
        uptime: 123456,
        version: '1.0.0',
        timestamp: new Date().toISOString()
      } as T;
    }

    // Return appropriate mock data based on the request
    throw new Error(`Mock not implemented for ${method} ${path}`);
  }

  private async *mockStreamingRequest(method: string, path: string, body?: any): AsyncIterableIterator<any> {
    // Simulate streaming response
    yield { delta: 'Processing...', finished: false };
    yield { delta: ' Complete!', finished: true };
  }
}

export const createTestAPIClient = (options?: { apiKey?: string; baseUrl?: string }) => {
  return new MockIntelligenceAPIClient(options?.baseUrl, options?.apiKey);
};