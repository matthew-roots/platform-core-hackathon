# The Anatomy of Access Token

The access token is a crucial part of the authentication and authorization system in the Roots AI Platform. It is used to securely identify users and grant them access to various resources and services within the platform.

## Table of Contents

- [The Anatomy of Access Token](#the-anatomy-of-access-token)
  - [Table of Contents](#table-of-contents)
  - [Access Token Overview](#access-token-overview)
  - [Token Claims](#token-claims)
  - [Usage](#usage)
  - [Validation](#validation)
    - [Validation Flow](#validation-flow)
    - [Error Handling](#error-handling)
  - [Token Exchange](#token-exchange)
    - [Illustration of Identity Provider Token Exchange](#illustration-of-identity-provider-token-exchange)
    - [Illustration of API Key Exchange](#illustration-of-api-key-exchange)
  - [Security Considerations](#security-considerations)
  - [See Also](#see-also)

## Access Token Overview

The basic structure of the token is defined in the [`Token` interface](types/token.ts:6) and implemented in the [`authDataToAccessToken()` method](services/identity/backend/utils/token.utils.ts:60).

This token is produced by the Identity service and can be received in exchange for either an identity provider access token or an API key.

## Token Claims

The token has the following properties:

- [`iss`](types/token.ts:8): Issuer, reflecting the Platform and its environment type.
- [`sub`](types/token.ts:12): Subject, a colon-separated pair of values. The first part is the [`SubjectType`](types/subject.ts:1) (`user` or `apikey`), and the second is the ID of the user or API key.
- [`imp`](types/token.ts:13): (Optional) Impersonated user, reflecting the ID of the user being impersonated. Only a user can impersonate another user.
- [`aud`](types/token.ts:14): Audience, reflecting the targeted scope of the token, which is always `https://platform.rootsautomation.com`. This value allows us to verify that the token is intended for the Platform.
- [`tid`](types/token.ts:15): Tenant ID, limiting access to the tenant for which the token is issued.
- [`pids`](types/token.ts:16): Project IDs, a list of project IDs for which the token is issued.
- [`scp`](types/token.ts:17): Scopes, a list of permission keys granted by the token.
- [`iat`](types/token.ts:18): Issued at, a timestamp indicating when the token was issued.
- [`exp`](types/token.ts:19): Expiration, a timestamp indicating when the token expires.

## Usage

All API requests require an access token to be passed in the `Authorization` header as a bearer token, unless explicitly noted otherwise.

```curl
-H "Authorization: Bearer <token>"
```

## Validation

Token validation is handled by the [`Auth` middleware](services/auth/backend/middleware/auth.ts:10). The middleware performs the following steps:

1. Extracts the token from the `Authorization` header.
2. Verifies the token's signature and expiration.
3. Decodes the token to retrieve the claims.
4. Converts the token claims into an [`AuthData` object](types/auth.ts:6), which is then used for authorization and other runtime purposes.

### Validation Flow

```mermaid
sequenceDiagram
    participant Client
    participant Gateway
    participant AuthMiddleware as Auth Middleware
    participant TokenService as Token Service

    Client->>Gateway: API Request with Access Token
    Gateway->>AuthMiddleware: Forward request for authentication
    AuthMiddleware->>TokenService: getAuthDataFromAccessToken(token)
    TokenService->>TokenService: Verify and decode token
    alt Token is valid
        TokenService-->>AuthMiddleware: Return AuthData
        AuthMiddleware-->>Gateway: Authentication successful
        Gateway-->>Client: API Response
    else Token is invalid
        TokenService-->>AuthMiddleware: Throw Unauthenticated error
        AuthMiddleware-->>Gateway: Authentication failed
        Gateway-->>Client: 401 Unauthorized
    end
```

### Error Handling

If the token is invalid for any reason (e.g., expired, invalid signature, or malformed), the `Auth` middleware will reject the request with a `401 Unauthorized` status code.

## Token Exchange

An access token can be obtained by making a `POST` request to the `/token/authenticate` endpoint.

### Illustration of Identity Provider Token Exchange

Exchange an identity provider (IDP) token for a Platform access token. This requires the `token` from the IDP and the `tenantId` you want to access.

```curl
curl -X POST https://api.platform.rootsautomation.com/identity/token/authenticate \
  -H "Content-Type: application/json" \
  -d '{
    "token": "idp-token-goes-here",
    "tenantId": "tenant-id-goes-here"
  }'
```

### Illustration of API Key Exchange

Exchange an API key for a Platform access token.

```curl
curl -X POST https://api.platform.rootsautomation.com/identity/token/authenticate \
  -H "Content-Type: application/json" \
  -d '{
    "apiKey": "api-key-goes-here"
  }'
```

## Security Considerations

- **Storage**: Do not store access tokens in `localStorage`. Use secure, HTTP-only cookies or in-memory storage to mitigate the risk of cross-site scripting (XSS) attacks.
- **Transmission**: Always transmit access tokens over HTTPS to prevent them from being intercepted.
- **Lifetime**: Access tokens are short-lived. When a token expires, your application should be able to refresh it or prompt the user to re-authenticate.

---

## See Also

- For a detailed overview of the end-to-end authentication process, see the [Authentication Flow](documentation/authentication-flow.md) document.
