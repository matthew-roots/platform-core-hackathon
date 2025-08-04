# Platform Core

This repository contains the core backend services for the platform.

## Table of Contents

- [Platform Core](#platform-core)
  - [Table of Contents](#table-of-contents)
  - [Introduction](#introduction)
    - [Domains](#domains)
    - [API Principles](#api-principles)
  - [Technology Stack](#technology-stack)
  - [Local Development](#local-development)
  - [Authentication](#authentication)
    - [API Key](#api-key)
    - [Access Token](#access-token)
  - [Common Workflows](#common-workflows)
    - [User Sign-in](#user-sign-in)
    - [Tenant Selection and Token Exchange](#tenant-selection-and-token-exchange)
  - [Client SDK](#client-sdk)

## Introduction

This service provides the core backend APIs for the platform, built with Encore.ts and Prisma. It exposes a TypeScript client SDK and an OpenAPI specs that could be used to generate clients in other languages.

### Domains

The application is divided into the following domains:

- **Identity**: Manages user authentication and authorization.
  - **API Keys**: For programmatic access.
  - **Users**: For user accounts.
- **Roles and Permissions**: Manages user roles and their associated permissions.
- **Tenant and Project management**: Manages tenants and their projects.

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

Most API requests require authentication. You'll need to include either an API Key or an Access Token in the headers of each request. Here are examples in curl for brevity:

### API Key

```curl
-H "X-API-Key=..."
```

### Access Token

```curl
-H "Authorization: Bearer ..."
```

## Common Workflows

This section outlines some of the key workflows in the system.

### User Sign-in

```mermaid
sequenceDiagram
    participant User
    participant PlatformCore as Platform Core
    participant IdentityProvider as Identity Provider (Azure B2C)

    User->>PlatformCore: Wants to sign in
    PlatformCore->>PlatformCore: Look up domain hint for user's identity provider
    PlatformCore->>User: Redirect to Identity Provider
    User->>IdentityProvider: Authenticates with SSO
    IdentityProvider->>User: Returns token
    User->>PlatformCore: Presents token
    PlatformCore->>PlatformCore: Validate token
    PlatformCore->>PlatformCore: Lookup user by immutable ID (or email for new users)
    PlatformCore-->>User: Signed in
```

```yaml
arazzo: '1.0.0'
info:
  title: User Sign-in
  version: '1.0.0'
  description: A workflow for a user to sign in.
sourceDescriptions:
  - name: Identity
    url: ./openapi/identity.yaml
workflows:
  - workflowId: user-sign-in
    summary: User Sign-in
    steps:
      - stepId: lookup-identity-provider
        description: Look up the identity provider for the user's email domain.
        operationId: Identity_GetIdentityProviderByDomain
        parameters:
          - name: domain
            in: query
            value: $inputs.emailDomain
      - stepId: authenticate-user
        description: Authenticate the user with the identity provider.
        type: event
      - stepId: validate-token
        description: Validate the token returned by the identity provider.
        operationId: Identity_ValidateToken
        parameters:
          - name: token
            in: body
            value: $steps.authenticate-user.outputs.token
      - stepId: get-user
        description: Get the user from the database.
        operationId: Identity_GetUserByImmutableId
        parameters:
          - name: immutableId
            in: path
            value: $steps.validate-token.outputs.claims.sub
```

### Tenant Selection and Token Exchange

```mermaid
sequenceDiagram
    participant User
    participant PlatformCore as Platform Core

    User->>PlatformCore: Selects tenant and requests token exchange
    PlatformCore->>PlatformCore: Validate SSO access token
    PlatformCore->>PlatformCore: Lookup user by immutable ID
    PlatformCore->>PlatformCore: Check if user belongs to tenant
    PlatformCore->>PlatformCore: Fetch projects and permissions for user in tenant
    PlatformCore->>User: Return auth access token
```

```yaml
arazzo: '1.0.0'
info:
  title: Tenant Selection and Token Exchange
  version: '1.0.0'
  description: A workflow for a user to select a tenant and exchange their SSO access token for an auth access token.
sourceDescriptions:
  - name: Identity
    url: ./openapi/identity.yaml
  - name: Tenant
    url: ./openapi/tenant.yaml
workflows:
  - workflowId: tenant-selection-and-token-exchange
    summary: Tenant Selection and Token Exchange
    steps:
      - stepId: validate-sso-token
        description: Validate the user's SSO access token.
        operationId: Identity_ValidateToken
        parameters:
          - name: token
            in: body
            value: $inputs.ssoAccessToken
      - stepId: get-user
        description: Get the user from the database.
        operationId: Identity_GetUserByImmutableId
        parameters:
          - name: immutableId
            in: path
            value: $steps.validate-sso-token.outputs.claims.sub
      - stepId: get-user-tenant
        description: Get the user's tenant.
        operationId: Tenant_GetUserTenant
        parameters:
          - name: userId
            in: path
            value: $steps.get-user.outputs.id
          - name: tenantId
            in: path
            value: $inputs.tenantId
      - stepId: get-tenant-projects
        description: Get the projects for the tenant.
        operationId: Tenant_GetTenantProjects
        parameters:
          - name: tenantId
            in: path
            value: $inputs.tenantId
      - stepId: get-user-permissions
        description: Get the user's permissions for the tenant.
        operationId: Permissions_GetUserPermissions
        parameters:
          - name: userId
            in: path
            value: $steps.get-user.outputs.id
          - name: tenantId
            in: path
            value: $inputs.tenantId
      - stepId: generate-auth-token
        description: Generate an auth access token for the user.
        operationId: Identity_GenerateAuthToken
        parameters:
          - name: userId
            in: body
            value: $steps.get-user.outputs.id
          - name: tenantId
            in: body
            value: $inputs.tenantId
          - name: projects
            in: body
            value: $steps.get-tenant-projects.outputs
          - name: permissions
            in: body
            value: $steps.get-user-permissions.outputs
```

## Client SDK

The best way to explore the client SDK is to use the Encore dashboard. However, here is a brief example of how to use the generated TypeScript client SDK to interact with the services:

```typescript
import { Client } from '@encore.dev/client';

const client = new Client();

async function main() {
  // Create a tenant
  const tenant = await client.Tenant.CreateTenant({
    name: 'My Tenant',
  });

  // Create a project
  const project = await client.Tenant.CreateProject({
    name: 'My Project',
    tenantId: tenant.id,
  });

  // Create a user
  const user = await client.Identity.CreateUser({
    email: 'test@example.com',
  });

  // Associate the user with the project
  await client.Tenant.AddUserToProject({
    userId: user.id,
    projectId: project.id,
    role: 'annotator',
  });

  // Look up the user's identity provider
  const identityProvider = await client.Identity.GetIdentityProviderByDomain({
    domain: 'example.com',
  });

  // Exchange the user's SSO access token for an auth access token
  const authToken = await client.Identity.ExchangeSsoToken({
    ssoToken: '...',
    tenantId: tenant.id,
  });
}

main();
```
