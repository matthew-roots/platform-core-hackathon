from enum import Enum


class FlowDirectiveEnum(str, Enum):
    """Represents different transition options for a workflow"""

    CONTINUE = "continue"
    EXIT = "exit"
    END = "end"


class HttpMethod(str, Enum):
    """HTTP methods"""

    GET = "GET"
    POST = "POST"
    PUT = "PUT"
    DELETE = "DELETE"
    PATCH = "PATCH"
    HEAD = "HEAD"
    OPTIONS = "OPTIONS"


class HttpOutput(str, Enum):
    """HTTP call output format"""

    RAW = "raw"
    CONTENT = "content"
    RESPONSE = "response"


class AsyncApiProtocol(str, Enum):
    """AsyncAPI protocols"""

    AMQP = "amqp"
    AMQP1 = "amqp1"
    ANYPOINTMQ = "anypointmq"
    GOOGLEPUBSUB = "googlepubsub"
    HTTP = "http"
    IBMMQ = "ibmmq"
    JMS = "jms"
    KAFKA = "kafka"
    MERCURE = "mercure"
    MQTT = "mqtt"
    MQTT5 = "mqtt5"
    NATS = "nats"
    PULSAR = "pulsar"
    REDIS = "redis"
    SNS = "sns"
    SOLACE = "solace"
    SQS = "sqs"
    STOMP = "stomp"
    WS = "ws"


class ProcessReturnType(str, Enum):
    """Process return types"""

    STDOUT = "stdout"
    STDERR = "stderr"
    CODE = "code"
    ALL = "all"
    NONE = "none"


class ListenReadType(str, Enum):
    """Listen read types"""

    DATA = "data"
    ENVELOPE = "envelope"
    RAW = "raw"


class OAuth2Grant(str, Enum):
    """OAuth2 grant types"""

    AUTHORIZATION_CODE = "authorization_code"
    CLIENT_CREDENTIALS = "client_credentials"
    PASSWORD = "password"
    REFRESH_TOKEN = "refresh_token"
    TOKEN_EXCHANGE = "urn:ietf:params:oauth:grant-type:token-exchange"


class ClientAuthentication(str, Enum):
    """OAuth2 client authentication methods"""

    CLIENT_SECRET_BASIC = "client_secret_basic"
    CLIENT_SECRET_POST = "client_secret_post"
    CLIENT_SECRET_JWT = "client_secret_jwt"
    PRIVATE_KEY_JWT = "private_key_jwt"
    NONE = "none"


class OAuth2TokenRequestEncoding(str, Enum):
    """OAuth2 token request encoding"""

    FORM_URLENCODED = "application/x-www-form-urlencoded"
    JSON = "application/json"


class ContainerCleanupPolicy(str, Enum):
    """Container cleanup policies"""

    ALWAYS = "always"
    NEVER = "never"
    EVENTUALLY = "eventually"


class ExtensionTarget(str, Enum):
    """Extension targets"""

    CALL = "call"
    COMPOSITE = "composite"
    EMIT = "emit"
    FOR = "for"
    LISTEN = "listen"
    RAISE = "raise"
    RUN = "run"
    SET = "set"
    SWITCH = "switch"
    TRY = "try"
    WAIT = "wait"
    ALL = "all"
