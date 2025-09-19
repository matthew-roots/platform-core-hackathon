# Authentication Flow

Most API requests require authentication.

## Table of Contents

- [Authentication Flow](#authentication-flow)
  - [Table of Contents](#table-of-contents)
  - [Authentication Mechanisms](#authentication-mechanisms)
    - [API Key](#api-key)
    - [Access Token](#access-token)
  - [Common Workflows](#common-workflows)
    - [User Sign-in](#user-sign-in)
    - [API Key Authentication](#api-key-authentication)
    - [Organization Selection and Token Exchange](#organization-selection-and-token-exchange)
  - [Client SDK](#client-sdk)
  - [See Also](#see-also)

## Authentication Mechanisms

You'll need to include either an API Key or an Access Token in the headers of each request. Here are examples in curl for brevity:

### API Key

```curl
-H "X-API-Key=..."
```

### Access Token

```curl
-H "Authorization: Bearer ..."
```

## Common Workflows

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

### API Key Authentication

This workflow illustrates how a client application or service can authenticate programmatically using a pre-issued API key.

```mermaid
sequenceDiagram
    participant ClientApp as Client Application
    participant PlatformCore as Platform Core

    ClientApp->>PlatformCore: API Request with X-API-Key header
    PlatformCore->>PlatformCore: Validate API Key
    alt API Key is valid
        PlatformCore-->>ClientApp: API Response
    else API Key is invalid
        PlatformCore-->>ClientApp: 401 Unauthorized
    end
```

### Organization Selection and Token Exchange

After a user signs in, they receive an identity provider (IDP) token. To access a specific organization, the user's client application must exchange this IDP token for a Platform-specific access token.

```mermaid
sequenceDiagram
    participant User
    participant PlatformCore as Platform Core

    User->>PlatformCore: Selects organization and requests token exchange
    PlatformCore->>PlatformCore: Call identity.authenticate(token, organizationId)
    PlatformCore->>PlatformCore: Validate IDP token and user's organization access
    PlatformCore->>PlatformCore: Fetch projects and permissions for user in organization
    PlatformCore->>PlatformCore: Generate new Platform Access Token
    PlatformCore-->>User: Return Platform Access Token
```

```yaml
arazzo: '1.0.0'
info:
  title: Organization Selection and Token Exchange
  version: '1.0.0'
  description: A workflow for a user to select a organization and exchange their SSO access token for a Platform access token.
sourceDescriptions:
  - name: Identity
    url: ./openapi/identity.yaml
workflows:
  - workflowId: organization-selection-and-token-exchange
    summary: Organization Selection and Token Exchange
    steps:
      - stepId: exchange-token
        description: Exchange the SSO access token for a Platform-specific access token for the selected organization.
        operationId: Identity_Authenticate
        parameters:
          - name: body
            in: body
            value:
              token: $inputs.ssoAccessToken
              organizationId: $inputs.organizationId
```

## Client SDK

Here is a brief example of how to use the generated TypeScript client SDK to interact with the services:

```typescript
import Client, { Environment, Local } from "@roots-ai/platform-frontend/client";

// Making request to locally running backend...
const client = new Client(Local);
// or to a specific deployed environment
// const client = new Client(Environment("staging"));

// Exchange the user's SSO access token for an auth access token
const authToken = await client.identity.authenticate({
  token: '...',
  organizationId: organization.id,
});
```

## See Also

- [Anatomy of Access Token](documentation/anatomy-of-access-token.md)
