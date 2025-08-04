# Frontend Scaffolding - Roots Platform

This directory contains the frontend scaffolding for the platform-core monorepo, implementing a micro-frontend architecture designed for scalability and maintainability.

## 🏗️ Architecture Overview

### Directory Structure

```
frontend/
├── app-shell/                    # Core frontend infrastructure
│   ├── components/              # Shared UI components (Header, Sidebar, Footer)
│   ├── hooks/                   # App-shell specific hooks
│   ├── src/                     # Core app shell source code
│   │   ├── AppShell.tsx        # Main app wrapper with providers
│   │   ├── context/            # Global context management
│   │   ├── layouts/            # Page layouts (MainLayout)
│   │   ├── providers/          # Feature flag and other providers
│   │   ├── router/             # Centralized routing configuration
│   │   └── styles/             # Global CSS and theming
│   ├── package.json            # App-shell dependencies
│   └── tsconfig.json           # TypeScript configuration
├── components/                  # Shared components across the app
├── hooks/                      # Shared hooks and utilities
├── public/                     # Static assets
├── routes/                     # Application pages and routes
│   └── hello-world/           # Example: Hello World demonstration page
├── styles/                     # Global styles and themes
├── src/                       # Main application entry point
├── package.json               # Frontend application dependencies
├── tsconfig.json              # TypeScript configuration
├── vite.config.ts             # Vite build configuration
└── index.html                 # HTML template
```

### Micro-Frontend Approach

The architecture is designed with a **micro-frontend mindset**:

1. **App Shell** (`app-shell/`) - Provides core infrastructure:
   - React Query for API state management
   - React Router v7 for navigation
   - LaunchDarkly for feature flags
   - Global context and state management
   - Consistent layouts and components

2. **Routes** (`routes/`) - Individual pages:
   - Each route is self-contained
   - Uses app-shell's infrastructure
   - Easy to add new pages with minimal effort

3. **Service Integration** - Future service-specific frontend code will reside in:
   - `services/[service-name]/frontend/`
   - Service routes will be registered in app-shell's router
   - Maintains separation of concerns

## 🚀 Tech Stack

- **Framework**: React 19 (latest)
- **Routing**: React Router v7
- **API State**: Tanstack Query (React Query)
- **State Management**: xState (state machines with visual editor support)
- **Feature Flags**: LaunchDarkly
- **Styling**: CSS + Tailwind-style utility classes
- **Build Tool**: Vite
- **Testing**: Vitest
- **Type Safety**: TypeScript
- **Linting**: Biome

## 🎯 Key Features

### 1. Feature Flag Integration
- **Default OFF** on non-local environments
- LaunchDarkly integration with React hooks
- Feature flags synced to global state

### 2. URL State Management
- Pagination, filtering, sorting via query parameters
- React Router v7 for state persistence
- Shareable URLs with application state

### 3. Global Context Management
- User authentication state
- UI preferences (theme, sidebar state)
- Feature flag state
- Loading states

### 4. Performance Optimizations
- Code splitting with Vite
- Lazy loading of routes
- Optimized bundle chunks
- IndexedDB for client-side storage

### 5. Developer Experience
- Hot module replacement
- TypeScript throughout
- Path mapping for clean imports
- Biome for consistent formatting

## 🚦 Getting Started

### Prerequisites
- Node.js v22 LTS
- pnpm (specified in packageManager)

### Installation & Development

```bash
# From the root of the monorepo
pnpm install

# Start the frontend development server
cd frontend
pnpm dev
```

The development server will start on `http://localhost:3000` and automatically open in your browser.

### Building for Production

```bash
cd frontend
pnpm build
```

## 📖 Usage Examples

### Adding a New Page

1. Create a new directory in `routes/`:
```bash
mkdir frontend/routes/my-new-page
```

2. Create the page component:
```tsx
// frontend/routes/my-new-page/MyNewPage.tsx
import React from 'react';
import { useGlobalContext } from '../../app-shell/src/context/GlobalContext';

export const MyNewPage: React.FC = () => {
  const { state } = useGlobalContext();
  
  return (
    <div>
      <h1 className="page-title">My New Page</h1>
      <p>Feature flags: {JSON.stringify(state.featureFlags)}</p>
    </div>
  );
};
```

3. Register the route in `app-shell/src/router/AppRouter.tsx`:
```tsx
import { MyNewPage } from '../../../routes/my-new-page/MyNewPage';

// Add to the Routes component:
<Route path="my-new-page" element={<MyNewPage />} />
```

### Using Feature Flags

```tsx
import { useFeatureFlag } from '../hooks';

const MyComponent = () => {
  const isNewUIEnabled = useFeatureFlag('new-ui-enabled', false);
  
  return (
    <div>
      {isNewUIEnabled ? <NewUI /> : <LegacyUI />}
    </div>
  );
};
```

### Managing Global State

```tsx
import { useGlobalContext } from '../app-shell/src/context/GlobalContext';

const MyComponent = () => {
  const { state, dispatch } = useGlobalContext();
  
  const handleToggleTheme = () => {
    dispatch({
      type: 'SET_UI',
      payload: { theme: state.ui.theme === 'light' ? 'dark' : 'light' }
    });
  };
  
  return (
    <button onClick={handleToggleTheme}>
      Current theme: {state.ui.theme}
    </button>
  );
};
```

## 🧪 Demo

Visit the **Hello World** page at `/hello` to see:
- Global state management in action
- Feature flag integration
- Local state examples
- Architecture overview
- Quick navigation links

## 🔮 Future Enhancements

1. **Service Integration**: Connect service-specific frontend code
2. **Advanced Routing**: Nested routes with service boundaries
3. **Theme System**: Complete dark/light mode implementation
4. **Testing Setup**: Component and integration test suites
5. **Storybook**: Component documentation and testing
6. **PWA Features**: Offline support and caching strategies

## 📚 Related Documentation

- [Authentication Flow](../documentation/authentication-flow.mdx)
- [User-Tenant Relationship](../documentation/user-tenant-relationship.mdx)
- [Access Token Anatomy](../documentation/anatomy-of-access-token.mdx)
- [Service Architecture](../services/README.md)

---

This scaffolding provides a solid foundation for building a scalable, maintainable frontend application that can grow with your platform's needs while maintaining consistency and performance.
