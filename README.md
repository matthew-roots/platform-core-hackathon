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
- **Tenant and Project management**: Manages tenants and their projects.
- **Work Item management**: Manages flows associated with processed documents.

### API Principles

The API is designed with the following principles in mind:

- **JSON API-compliant**: The API follows many of the principles of the [JSON API specification](https://jsonapi.org/), including standardized response structures for resources, relationships, and errors.
- **Tenant-aware**: API endpoints are tenant-aware, meaning that they operate within the context of a specific tenant.
- **Single Tenant Access**: Each request is scoped to a single tenant.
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

2. **Install Encore:**

   Follow the instructions on the [Encore website](https://encore.dev/docs/install) to install the Encore CLI.

3. **Set up the environment:**

   This command handles the initial one-time setup. It will:
   - Install Node modules
   - Create a local secrets file (`.secrets.local.cue`) from the sample if it doesn't exist.
   - Start the Cosmos DB emulator using Docker.
   - Initialize the Cosmos DB containers.
   - Generate the Prisma client.
   - Run database migrations for PostgreSQL.

   ```bash
   make setup
   ```

4. **Seed the databases:**

   Populate the PostgreSQL and Cosmos DB databases with test data.

   ```bash
   make db-seed
   ```

5. **Start the development server:**

   This starts the Encore development server, which also makes Prisma Studio available.

   ```bash
   make dev
   ```

6. **Lint code:**

   ```bash
   make lint
   ```

7. **Run tests:**

   ```bash
   make test
   ```

8. **Explore the services:**

- **Encore Dashboard**: [http://localhost:9400](http://localhost:9400)
- **Prisma Studio**: [http://localhost:5555](http://localhost:5555)
- **Cosmos Explorer**: [http://localhost:8081/_explorer/index.html](http://localhost:8081/_explorer/index.html)

9. **[Optional] Run Temporal in memory**

   Download the Temporal CLI, follow the instructions for your respective OS [Setup Temporal CLI](https://learn.temporal.io/getting_started/python/dev_environment/?os=linux#set-up-a-local-temporal-service-for-development-with-temporal-cli)

   If running on Linux/WSL, you could also run any of the following commands
   ```bash
   # using install script
   curl -sSf https://temporal.download/cli.sh | sh

   # using snap
   sudo snap install temporal
   ```

   Once you've installed Temporal CLI and added it to your `PATH`, open a new Terminal window and run the following command
   ```bash
   # run directly
   temporal server start-dev
   
   # use makefile
   make temporal
   ```

   This command starts a local Temporal Service. It starts the Web UI, creates the default Namespace, and uses an in-memory database.
   - The Temporal Service will be available on `localhost:7233`.
   - The Temporal Web UI will be available at [`http://localhost:8233`](http://localhost:8233).
   
   Leave the local Temporal Service running as you work (as data won't be persisted). You can stop the Temporal Service at any time by pressing `CTRL+C`.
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

// Create a tenant
const tenant = await client.tenant.createTenant({
  name: 'My Tenant',
});

// Create a project
const project = await client.tenant.createProject({
  name: 'My Project',
  tenantId: tenant.id,
});

// Create a user
const user = await client.identity.createUser({
  email: 'test@example.com',
});

// Associate the user with the project
await client.tenant.addUserToProject({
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
  tenantId: tenant.id,
});
```
