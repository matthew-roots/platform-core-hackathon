from typing import List, Optional, Union
from pydantic import Field

from .base import ServerlessWorkflowModel, UriTemplate
from .literals import ClientAuthentication, OAuth2TokenRequestEncoding, OAuth2Grant


# OAuth2 Models
class OAuth2Token(ServerlessWorkflowModel):
    """Represents an OAuth2 token"""

    token: str = Field(..., description="The security token to use")
    type: str = Field(..., description="The type of the security token to use")


class OAuth2Client(ServerlessWorkflowModel):
    """OAuth2 client configuration"""

    id: str = Field(..., description="The client id to use")
    secret: Optional[str] = Field(None, description="The client secret to use, if any")
    assertion: Optional[str] = Field(
        None,
        description="A JWT containing a signed assertion with your application credentials",
    )
    authentication: ClientAuthentication = Field(
        ClientAuthentication.CLIENT_SECRET_POST,
        description="The authentication method to use to authenticate the client",
    )


class OAuth2TokenRequest(ServerlessWorkflowModel):
    """OAuth2 token request configuration"""

    encoding: OAuth2TokenRequestEncoding = Field(
        OAuth2TokenRequestEncoding.FORM_URLENCODED,
        description="OAuth2 token request encoding",
    )


class OAuth2AuthenticationProperties(ServerlessWorkflowModel):
    """OAuth2 authentication properties"""

    authority: Optional[UriTemplate] = Field(
        None, description="The URI that references the OAuth2 authority to use"
    )
    grant: Optional[OAuth2Grant] = Field(None, description="The grant type to use")
    client: Optional[OAuth2Client] = Field(
        None, description="The definition of an OAuth2 client"
    )
    request: Optional[OAuth2TokenRequest] = Field(
        None, description="The configuration of an OAuth2 token request"
    )
    issuers: Optional[List[str]] = Field(
        None,
        description="A list that contains valid issuers that will be used to check against the issuer of generated tokens",
    )
    scopes: Optional[List[str]] = Field(
        None, description="The scopes, if any, to request the token for"
    )
    audiences: Optional[List[str]] = Field(
        None, description="The audiences, if any, to request the token for"
    )
    username: Optional[str] = Field(
        None, description="The username to use. Used only if the grant type is Password"
    )
    password: Optional[str] = Field(
        None, description="The password to use. Used only if the grant type is Password"
    )
    subject: Optional[OAuth2Token] = Field(
        None,
        description="The security token that represents the identity of the party on behalf of whom the request is being made",
    )
    actor: Optional[OAuth2Token] = Field(
        None,
        description="The security token that represents the identity of the acting party",
    )


class OAuth2ConnectAuthenticationProperties(OAuth2AuthenticationProperties):
    """OAuth2 Connect authentication properties with endpoints"""

    class OAuth2Endpoints(ServerlessWorkflowModel):
        """OAuth2 endpoint configurations"""

        token: str = Field(
            "/oauth2/token", description="The relative path to the token endpoint"
        )
        revocation: str = Field(
            "/oauth2/revoke", description="The relative path to the revocation endpoint"
        )
        introspection: str = Field(
            "/oauth2/introspect",
            description="The relative path to the introspection endpoint",
        )

    endpoints: Optional[OAuth2Endpoints] = Field(
        None, description="The endpoint configurations for OAuth2"
    )


class SecretBasedAuthenticationPolicy(ServerlessWorkflowModel):
    """Secret-based authentication policy"""

    use: str = Field(
        ..., min_length=1, description="The name of the authentication policy to use"
    )


# Authentication Policy Models
class BasicAuthenticationProperties(ServerlessWorkflowModel):
    """Basic authentication properties"""

    username: str = Field(..., description="The username to use")
    password: str = Field(..., description="The password to use")


class BearerAuthenticationProperties(ServerlessWorkflowModel):
    """Bearer authentication properties"""

    token: str = Field(..., description="The bearer token to use")


class DigestAuthenticationProperties(ServerlessWorkflowModel):
    """Digest authentication properties"""

    username: str = Field(..., description="The username to use")
    password: str = Field(..., description="The password to use")


class AuthenticationPolicy(ServerlessWorkflowModel):
    """Authentication policy definition"""

    basic: Optional[
        Union[BasicAuthenticationProperties, SecretBasedAuthenticationPolicy]
    ] = None
    bearer: Optional[
        Union[BearerAuthenticationProperties, SecretBasedAuthenticationPolicy]
    ] = None
    digest: Optional[
        Union[DigestAuthenticationProperties, SecretBasedAuthenticationPolicy]
    ] = None
    oauth2: Optional[
        Union[OAuth2ConnectAuthenticationProperties, SecretBasedAuthenticationPolicy]
    ] = None
    oidc: Optional[
        Union[OAuth2AuthenticationProperties, SecretBasedAuthenticationPolicy]
    ] = None


class ReferenceableAuthenticationPolicy(ServerlessWorkflowModel):
    """Referenceable authentication policy"""

    use: Optional[str] = Field(
        None, min_length=1, description="The name of the authentication policy to use"
    )

    # Can also be an inline AuthenticationPolicy
    basic: Optional[
        Union[BasicAuthenticationProperties, SecretBasedAuthenticationPolicy]
    ] = None
    bearer: Optional[
        Union[BearerAuthenticationProperties, SecretBasedAuthenticationPolicy]
    ] = None
    digest: Optional[
        Union[DigestAuthenticationProperties, SecretBasedAuthenticationPolicy]
    ] = None
    oauth2: Optional[
        Union[OAuth2ConnectAuthenticationProperties, SecretBasedAuthenticationPolicy]
    ] = None
    oidc: Optional[
        Union[OAuth2AuthenticationProperties, SecretBasedAuthenticationPolicy]
    ] = None
