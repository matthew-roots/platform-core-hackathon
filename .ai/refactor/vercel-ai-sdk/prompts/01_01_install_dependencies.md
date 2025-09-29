# PROMPT 01_01: Install Dependencies & Update Package Configuration

**Agent**: api  
**Phase**: 1 - Foundation & Setup (Parallel)  
**Priority**: High  

## Objective
Install and configure Vercel AI SDK core packages across frontend and backend services with proper version constraints and catalog management.

## Context
This is a greenfield implementation using Vercel AI SDK for the intelligence service. This prompt installs the necessary Vercel AI SDK dependencies compatible with the Encore.ts architecture.

## Instructions

### 1. Update Root Package Catalog
Update `pnpm-workspace.yaml` catalog section to include AI SDK packages:

```yaml
catalog:
  ai: ^5.0.0
  '@ai-sdk/react': ^2.0.35
  '@ai-sdk/openai': ^2.0.0
  '@ai-sdk/anthropic': ^2.0.9
  zod: ^4.1.8
```

### 2. Add Backend Dependencies
Update `services/intelligence/package.json`:

```json
{
  "dependencies": {
    "ai": "catalog:",
    "@ai-sdk/openai": "catalog:",
    "@ai-sdk/anthropic": "catalog:",
    "zod": "catalog:"
  }
}
```

### 3. Add Frontend Dependencies
Update `frontend/package.json`:

```json
{
  "dependencies": {
    "ai": "catalog:",
    "@ai-sdk/react": "catalog:",
    "@ai-sdk/openai": "catalog:",
    "@ai-sdk/anthropic": "catalog:"
  }
}
```

### 4. Installation Steps
```bash
# From project root
pnpm install

# Verify installation
pnpm list ai @ai-sdk/react @ai-sdk/openai @ai-sdk/anthropic

# Check for peer dependency issues
pnpm audit

# Run type checking
make type-check
```

### 5. Verify Compatibility
Ensure no conflicts with:
- Encore.ts dependencies
- React/Next.js versions
- TypeScript configuration

## Success Criteria
- [ ] All packages installed without errors
- [ ] No version conflicts in pnpm-lock.yaml
- [ ] `make type-check` passes
- [ ] `make build` completes successfully
- [ ] No peer dependency warnings

## Validation Commands
```bash
# Test that packages are accessible
node -e "require('ai')"
node -e "require('@ai-sdk/openai')"
node -e "require('@ai-sdk/anthropic')"

# Verify in frontend
cd frontend && pnpm list ai @ai-sdk/react

# Verify in backend
cd services/intelligence && pnpm list ai @ai-sdk/openai
```

## Rollback Procedure
If issues occur:
```bash
# Revert changes
git checkout -- package.json pnpm-lock.yaml
git checkout -- frontend/package.json
git checkout -- services/intelligence/package.json

# Clean and reinstall
pnpm clean
pnpm install
```

## Notes
- AI SDK v5.0 requires Zod 4.1.8+ for optimal TypeScript performance
- AI SDK uses ESM modules - ensure tsconfig compatibility
- Monitor bundle size impact after installation
- All @ai-sdk/* packages should use version 2.0.0 or later for v5 compatibility