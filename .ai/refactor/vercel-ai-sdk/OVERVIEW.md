# Vercel AI SDK Implementation Overview

## Executive Summary

This document outlines the greenfield implementation plan for enhancing the platform-core intelligence service with Vercel AI SDK. This implementation will replace WebSocket streaming to the frontend with Vercel AI SDK's SSE format while keeping the LangGraph multi-agent architecture completely intact.

## Current State Analysis

### Architecture Components

- **Backend**: LangGraph multi-agent system with supervisor pattern
- **Streaming**: Custom WebSocket implementation using Encore's `api.streamOut`
- **Frontend**: Custom WebSocket client with XState actor pattern
- **State Management**: Redis-backed sessions with LangGraph checkpointing
- **Authentication**: JWT + API key validation for WebSocket connections

### Key Features to Preserve

1. Multi-agent orchestration (Intent, Workflow, Refinement, Validation agents)
2. Progressive workflow generation with real-time chunks
3. Session state management with conversation context
4. Organization-scoped authentication and multi-tenancy
5. Workflow revision tracking and validation
6. Knowledge graph integration for enhanced intelligence

## Target Architecture

### Technology Stack

- **Vercel AI SDK Core**: Streaming and provider abstraction for LLM calls
- **Vercel AI SDK UI**: React hooks (`useChat`) for frontend
- **Native Message Types**: Using Vercel's `Message` type instead of custom DTOs
- **Server-Sent Events (SSE)**: Replacing WebSocket for frontend streaming
- **LangGraph**: Preserved multi-agent orchestration system
- **Zod**: Type-safe schema validation

### Architecture Benefits

1. **Simplified Streaming**: Built-in backpressure and error handling with SSE
2. **Better Developer Experience**: TypeScript support, native React hooks
3. **Performance**: Improved latency with SSE vs WebSocket
4. **Multi-modal Support**: Images, files, and structured data
5. **Provider Flexibility**: Easy switching between OpenAI, Anthropic, Azure
6. **Ecosystem**: Large community and regular updates

## Implementation Strategy

### Phase 1: Foundation

- Install Vercel AI SDK dependencies
- Create type definitions and interfaces
- Set up core services structure
- Configure monitoring

### Phase 2: Backend Implementation

- Implement Vercel AI service core
- Update existing agents to use Vercel AI SDK internally
- Create streaming endpoints that call LangGraph
- Integrate with existing session management

### Phase 3: Frontend Migration

- Implement React hooks using Vercel AI SDK
- Build new chat components with native streaming
- Implement state management with XState
- Create UI components for chat interface

## Architecture Components

### Multi-Agent Architecture

The system maintains a sophisticated multi-agent architecture where specialized agents collaborate to process chat requests. Each agent uses Vercel AI SDK for its AI operations while maintaining its distinct role and responsibilities.

| Agent Component      | Role & Implementation                                    |
| -------------------- | ------------------------------------------------------- |
| Agent Orchestrator   | Coordinates agent execution flow and manages state     |
| Intent Agent         | Analyzes user intent using Vercel AI's generateObject  |
| Workflow Agent       | Generates workflows using Vercel AI's streamObject     |
| Refinement Agent     | Iteratively improves workflows with structured output  |
| Validation Agent     | Validates workflow syntax and business logic           |
| Canvas Integration   | Manages canvas visualization and real-time updates     |

Each agent:
- Maintains its own specialized logic and state
- Uses Vercel AI SDK as the underlying AI engine
- Communicates through the orchestrator
- Streams responses back to the chat interface

### API Endpoints

| Endpoint                        | Protocol | Purpose                                     |
| ------------------------------- | -------- | ------------------------------------------- |
| `/intelligence/chat`            | SSE      | Main chat endpoint for Vercel AI SDK useChat hook |
| `/intelligence/assistant`       | SSE      | Assistant endpoint for useAssistant hook (optional) |
| `/intelligence/completion`      | SSE      | Text completion endpoint for simpler requests |
| `/intelligence/sessions`        | HTTP     | Session management and persistence         |

### Frontend Components

| Component              | Purpose                                          |
| ---------------------- | ------------------------------------------------ |
| `useChat` hook         | Vercel AI SDK's native chat state and streaming |
| `useAssistant` hook    | Advanced assistant features with context        |
| XState Integration     | State management for complex interactions       |
| Message Components     | Display and interaction with chat messages      |

## Key Design Decisions

### Architecture Choices

1. **Multi-Agent System Preserved**: Agents remain as specialized services, not converted to tools
2. **Vercel AI as Infrastructure**: Used for streaming and generation, not replacing architecture
3. **SSE over WebSocket**: Better compatibility and simpler implementation using Vercel AI SDK
4. **XState Integration**: Robust state management for chat interactions

### Implementation Approach

- Greenfield implementation (no migration or compatibility layers)
- LangGraph supervisor and agent architecture preserved exactly
- Vercel AI SDK replaces WebSocket streaming to frontend
- Native Vercel AI SDK types used throughout (no custom DTOs)
- `Message[]` format replaces `ProcessRequestDto`
- `StreamingTextResponse` replaces `ProcessStreamChunkDto`
- Agents use Vercel AI SDK internally for LLM calls

## Documentation Requirements

### Technical Documentation

- API implementation guide
- Agent integration patterns
- State management guide
- Testing procedures

### User Documentation

- New streaming capabilities
- UI improvements
- Performance benefits
- Support procedures
