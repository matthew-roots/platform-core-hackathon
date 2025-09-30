# Vercel AI SDK Implementation Prompts

This directory contains detailed implementation prompts for building the intelligence service with Vercel AI SDK as a greenfield implementation.

## Execution Guide

### Phase 1: Foundation & Setup (Parallel Execution)

Run these prompts simultaneously as they don't depend on each other:

- **01_01_install_dependencies.md** - Agent: `api`

  - Install Vercel AI SDK packages
  - Update package configurations
  - Verify compatibility

- **01_02_create_type_definitions.md** - Agent: `agentic-llm-architect`

  - Define minimal type wrappers for Vercel AI SDK
  - Use native `Message` type (no custom DTOs)
  - Organization context and agent metadata only

### Phase 2: Backend Implementation (Parallel Execution)

Run after Phase 1 completes:

- **02_01_create_ai_service_core.md** - Agent: `api`

  - Implement provider management
  - Add retry and fallback logic
  - Set up telemetry

- **02_02_implement_streaming_endpoints.md** - Agent: `api`

  - Replace WebSocket with SSE endpoints
  - Use Vercel's native `Message[]` format
  - Return `StreamingTextResponse` (no custom chunks)

### Phase 3: Frontend Implementation (Parallel Execution)

Run after Phase 2 completes:

- **03_01_implement_use_chat_hook.md** - Agent: `llm-implementation-expert`

  - Implement useChat hook
  - Add connection management
  - Implement persistence

- **03_02_update_ui_components.md** - Agent: `llm-implementation-expert` (create this)

  - Update message components
  - Add streaming indicators
  - Handle tool invocations

- **03_03_implement_state_management.md** - Agent: `agentic-llm-architect` (create this)
  - Create XState machines
  - Integrate with hooks
  - Add offline support

## Quick Start

1. **Review the implementation overview**:

   ```
   ../.ai/refactor/vercel-ai-sdk/OVERVIEW.md
   ```

2. **Start with Phase 1** (both prompts in parallel):

   ```bash
   # Terminal 1 - Dependencies
   @agent-api < 01_01_install_dependencies.md

   # Terminal 2 - Types
   @agent-agentic-llm-architect < 01_02_create_type_definitions.md
   ```

3. **Verify Phase 1 completion**:

   ```bash
   make type-check
   make build
   ```

4. **Continue with Phase 2** (parallel execution)

5. **Continue with Phase 3** (parallel execution after Phase 2)

6. **Test after each phase**:
   ```bash
   make test
   ```

## Key Files Created

### Backend

- `services/intelligence/backend/services/ai-core.service.ts` - Core AI service
- `services/intelligence/routes/chat.ts` - Chat endpoint using native Vercel format
- `services/types/ai-sdk.types.ts` - Minimal type wrappers (uses Vercel's native types)

### Frontend - Core

- `frontend/app/lib/hooks/useAIChat.ts` - Custom chat hook
- `frontend/app/types/ai-sdk.types.ts` - Frontend types
- `frontend/app/routes/canvas/components/meta-agent/chat/` - Updated components

## Success Metrics

- ✅ All tests passing
- ✅ Error rate < 0.1%
- ✅ Latency targets met (p99 < 2s)
- ✅ Bundle size optimized
- ✅ All features implemented
- ✅ Documentation complete

## Notes

- Clean greenfield implementation
- Test thoroughly at each phase
- Monitor metrics closely
- Document all design decisions
- Coordinate with team for production deployment

## Support

For questions or issues during implementation:

1. Check the detailed OVERVIEW.md
2. Review error logs in Encore dashboard
3. Consult the Vercel AI SDK documentation
4. Contact the platform team

---
