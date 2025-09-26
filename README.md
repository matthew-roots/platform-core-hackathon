# Platform Core

This repository contains the core backend services for the platform.

## Table of Contents

- [Platform Core](#platform-core)
  - [Table of Contents](#table-of-contents)
  - [Introduction](#introduction)
    - [Detailed Documentation](#detailed-documentation)
    - [Domains](#domains)
    - [API Principles](#api-principles)
  - [Technology Stack](#technology-stack)
  - [Local Development](#local-development)
  - [Authentication](#authentication)
  - [Client SDK](#client-sdk)

## Introduction

This service provides the core backend APIs for the platform, built with Encore.ts and Prisma. It exposes a TypeScript client SDK and an OpenAPI specs that could be used to generate clients in other languages.

### Detailed Documentation

- [Authentication Flow](documentation/authentication-flow.md)
- [Anatomy of Access Token](documentation/anatomy-of-access-token.md)

### Domains

The application is divided into the following domains:

- **Identity**: Manages user authentication and authorization.
  - **API Keys**: For programmatic access.
  - **Users**: For user accounts.
- **Roles and Permissions**: Manages user roles and their associated permissions.
- **Organization and Project management**: Manages organizations and their projects.
- **Work Item management**: Manages flows associated with processed documents.

### API Principles

The API is designed with the following principles in mind:

- **JSON API-compliant**: The API follows many of the principles of the [JSON API specification](https://jsonapi.org/), including standardized response structures for resources, relationships, and errors.
- **Organization-aware**: API endpoints are organization-aware, meaning that they operate within the context of a specific organization.
- **Single Organization Access**: Each request is scoped to a single organization.
- **Authenticated**: All operations require proper authentication. Other services can implement authentication via token provided by Identity service.
- **Authorization:** All requests must be authorized to operate on a given resource.

## Technology Stack

- **Language**: Typescript
- **Framework**: [Encore.ts](https://encore.dev/docs/ts)
- **ORM**: [Prisma](https://www.prisma.io/)
- **Databases**:
  - **PostgreSQL**: For all data except for work items.
  - **Cosmos DB**: For work items.
- **Testing**:
  - **[Encore](https://encore.dev/docs/ts/develop/testing)**: Test environment orchestration.
  - **[Vitest](https://vitest.dev/)**: Run tests.
  - **[MSW](https://mswjs.io/)**: For mocking API requests.
  - **[Pactum](https://pactumjs.github.io/)**: For e2e, integration, and contract testing.
  - **[Prism](https://stoplight.io/open-source/prism)**: An open-source HTTP mock and proxy server.
  - **[Respect](https://redocly.com/respect-cli)**: To identify gaps in schemas, status codes, and content types, and evaluate success criteria
- **Code Quality**:
  - **[`tsc`](https://www.typescriptlang.org/docs/handbook/compiler-options.html)**: Lint typescript code
  - **[Biome](https://biomejs.dev/)**: Lint and format code
  - **[Spectral](https://stoplight.io/open-source/spectral)**: API style guide enforcer and linter
- **Durable Execution Platform**:
  - **[Temporal](https://temporal.io/)**: Code execution durability, resiliency, and observability.

## Local Development

To get started with local development, follow these steps:

1. **Clone the repository:**

   ```bash
   git clone <repository-url>
   cd platform-core
   ```

2. **Ensure Prerequisites are Met:**
   - Install Visual Studio Code.
   - Install Docker Desktop (or Docker Engine for Linux).
   - Install the "Dev Containers" extension in VS Code.
   - Open Your Project Folder:
   - Open the local folder containing your project files in VS Code.

3. **Launch DevContainer from VS Code or your IDE of choice:**
   Once the Dev Containers extension is installed, you can launch the DevContainer by reopening the project folder in a Dev Container. This can usually be done by clicking on the green or blue "Open a Remote Window" button in the bottom-left corner of the VS Code window and selecting "Reopen in Container".

   Once the DevContainer is running, you can open a terminal in VS Code and it will be automatically configured to use the development environment.

4. **Install Recommended Extensions in VS Code:**
  Once you open VS Code in Dev Container, it will offer to install the recommended extensions automatically. You can also manually install any additional extensions you find useful.

5. **Set up the environment:**

   - For `services`, update a local secrets file `services/.secrets.local.cue`

6. **Seed the databases:**

   Populate the PostgreSQL databases with test data.

   ```bash
   cd services
   make db-seed
   cd ..
   ```

7. **Start the development server:**

   - Start the Encore development server

   ```bash
   cd services
   make dev
   ```

   - Start Prisma Studio

   ```bash
   cd services
   make db-studio
   cd ..
   ```

   - Start Frontend Development Server

   ```bash
   cd frontend
   pnpm dev -- --host 0.0.0.0
   cd ..
   ```

   > The dev container build runs `pnpm install` for you; rerun it only after dependency changes.

   > If the VS Code window or terminal feels sluggish, use **Developer: Reload Window** or restart the dev container to clear a busy extension host.

8. **Lint code:**

   ```bash
   cd services
   make lint
   cd ..
   ```

9. **Run tests:**

   ```bash
   cd services
   make test
   cd ..
   ```

10. **Explore the services:**

    - Temporal UI: [http://localhost:8233](http://localhost:8233)
    - Temporal Server: [http://localhost:7233](http://localhost:7233)
    - PostgreSQL (Temporal): [http://localhost:5432](http://localhost:5432)
    - Azurite Blob: [http://localhost:10000](http://localhost:10000)
    - Azurite Queue: [http://localhost:10001](http://localhost:10001)
    - Azurite Table: [http://localhost:10002](http://localhost:10002)
    - Encore Dashboard: [http://localhost:9400](http://localhost:9400) (when running)
    - Prisma Studio: [http://localhost:5555](http://localhost:5555) (when running)
    - Frontend Dev Server: [http://localhost:5173](http://localhost:5173) (when running)

### Frontend-Only Development

If you only need to work on the frontend and don't need the backend services, you can use this simplified setup:

1. **Follow steps 1-4 above** to set up the dev container.

2. **Start just the frontend:**

    ```bash
    cd frontend
    pnpm install # skip inside the dev container; dependencies are already installed
    pnpm dev -- --host 0.0.0.0
    ```

    The frontend will be available at [http://localhost:5173](http://localhost:5173). The `--host 0.0.0.0` flag ensures the server is reachable through VS Code/Codespaces port forwarding on Windows.

    If the terminal becomes unresponsive, the quickest fix is usually **Developer: Reload Window** in VS Code.

    **Note:** Without the backend services running, some features may not work, but you can develop and test UI components, routing, and styling.

3. **Explore the services:**

    - Temporal UI: [http://localhost:8233](http://localhost:8233)
    - Temporal Server: [http://localhost:7233](http://localhost:7233)
    - PostgreSQL (Temporal): [http://localhost:5432](http://localhost:5432)
    - Azurite Blob: [http://localhost:10000](http://localhost:10000)
    - Azurite Queue: [http://localhost:10001](http://localhost:10001)
    - Azurite Table: [http://localhost:10002](http://localhost:10002)
    - Encore Dashboard: [http://localhost:9400](http://localhost:9400) (when running)
    - Prisma Studio: [http://localhost:5555](http://localhost:5555) (when running)
    - Frontend Dev Server: [http://localhost:5173](http://localhost:5173) (when running)

## Authentication

Most API requests require authentication. See [Authentication Flow](documentation/authentication-flow.md) and [the Anatomy of Access Token](documentation/anatomy-of-access-token.md) for details.

## Client SDK

The best way to explore the client SDK is to use the Encore dashboard. However, here is a brief example of how to use the generated TypeScript client SDK to interact with the services:

```typescript
import Client, { Environment, Local } from "@roots-ai/platform-frontend/client";

// Making request to locally running backend...
const client = new Client(Local);
// or to a specific deployed environment
// const client = new Client(Environment("staging"));

// Create a organization
const organization = await client.organization.createOrganization({
  name: 'My Organization',
});

// Create a project
const project = await client.organization.createProject({
  name: 'My Project',
  organizationId: organization.id,
});

// Create a user
const user = await client.identity.createUser({
  email: 'test@example.com',
});

// Associate the user with the project
await client.organization.addUserToProject({
  userId: user.id,
  projectId: project.id,
  role: 'annotator',
});

// Look up the user's identity provider
const identityProvider = await client.identity.listIdentityProviders({
  domain: 'example.com',
});

// Exchange the user's SSO access token for an auth access token
const authToken = await client.identity.authenticate({
  token: '...',
  organizationId: organization.id,
});
```
