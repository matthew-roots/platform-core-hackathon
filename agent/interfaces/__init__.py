"""
Reference:
https://rootsautomation.atlassian.net/wiki/spaces/pv2/pages/3453321218/RFC+TDD+Trigger+Service
"""

from enum import Enum
from http import HTTPMethod
from typing import Optional, Literal
from uuid import UUID

from pydantic import BaseModel, Field, Base64Bytes, field_validator


def to_camel_case(string: str) -> str:
    parts = string.split("_")
    return parts[0] + "".join(word.capitalize() for word in parts[1:])


class SourceType(str, Enum):
    GRAPH_MESSAGE = "GRAPH_MESSAGE"
    STORAGE_BLOB = "STORAGE_BLOB"
    HTTP_DIRECT = "HTTP_DIRECT"


class MatchingRuleOperator(str, Enum):
    EQUALS = "EQUALS"
    CONTAINS = "CONTAINS"
    REGEX = "REGEX"
    STARTS_WITH = "STARTS_WITH"
    ENDS_WITH = "ENDS_WITH"


class Identity(BaseModel):
    type: str
    id: str


class Base(BaseModel):
    class Config:
        alias_generator = to_camel_case
        validate_by_name = True


class EventBaseModel(Base):
    pass


class GraphMessageEvent(EventBaseModel):
    """
    // Microsoft Graph Message Event (Email) - Event Grid Schema
    // Source: https://learn.microsoft.com/en-us/azure/event-grid/outlook-events
    export interface GraphMessageEvent {
        id: string;
        topic: string;  // /organizations/{organization-id}/applications/{app-id}
        subject: string; // Users/{user-id}/Messages/{message-id}
        eventType: "Microsoft.Graph.MessageCreated" | "Microsoft.Graph.MessageUpdated" | "Microsoft.Graph.MessageDeleted";
        eventTime: string;
        data: {
            "@odata.type": "#Microsoft.OutlookServices.Notification";
            Id: string | null;
            SubscriptionExpirationDateTime: string;
            ChangeType: "created" | "updated" | "deleted";
            subscriptionId: string;
            resource: string; // Users/{user-id}/Messages/{message-id}
            clientState?: string;
            organizationId: string;
            resourceData: {
            Id: string;  // Message ID
            "@odata.etag": string;
            "@odata.id": string; // Users/{user-id}/Messages/{message-id}
            "@odata.type": "#Microsoft.OutlookServices.Message";
            Subject?: string;
            BodyPreview?: string;
            From?: {
                EmailAddress: {
                Name: string;
                Address: string;
                }
            };
            ToRecipients?: Array<{
                EmailAddress: {
                Name: string;
                Address: string;
                }
            }>;
            ReceivedDateTime?: string;
            HasAttachments?: boolean;
            };
        };
        dataVersion: string;
        metadataVersion: string;
    }
    """

    pass


class HttpTriggerEvent(EventBaseModel):
    """
    // Custom HTTP Event (Direct Function Trigger)
    export interface HttpTriggerEvent {
        method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
        url: string;
        headers: Record<string, string>;
        body?: any;
        query?: Record<string, string>;
        params?: Record<string, string>;
        identities?: Array<{
            type: string;
            id: string;
        }>;
    }
    """

    method: str | HTTPMethod
    url: str
    headers: dict = Field(..., default_factory=dict)
    body: Optional[Base64Bytes] = None
    query: Optional[dict] = Field(..., default_factory=dict)
    params: Optional[dict] = Field(..., default_factory=dict)
    identities: Optional[list[Identity]] = Field(..., default_factory=list)

    @field_validator("method")
    @classmethod
    def validate_http_method(cls, method: str | HTTPMethod) -> str:
        if isinstance(method, HTTPMethod):
            return str(method)
        if isinstance(method, str):
            method = method.upper()
        if method not in {m.value for m in HTTPMethod}:
            raise ValueError(f"Invalid HTTP method: {method}")
        return method


class StorageSftpEvent(EventBaseModel):
    """
    // Azure Storage SFTP Event - Event Grid Schema
    // Source: https://learn.microsoft.com/en-us/azure/event-grid/event-schema-blob-storage
    export interface StorageSftpEvent {
        id: string;
        topic: string; // /subscriptions/{sub-id}/resourceGroups/{rg}/providers/Microsoft.Storage/storageAccounts/{account}
        subject: string; // /blobServices/default/containers/{container}/blobs/{filename}
        eventType: "Microsoft.Storage.BlobCreated" | "Microsoft.Storage.BlobDeleted" | "Microsoft.Storage.BlobRenamed";
        eventTime: string;
        data: {
            api: "SftpCreate" | "SftpWrite" | "SftpCommit" | "SftpRename" | "SftpRemove";
            requestId: string;
            eTag: string;
            contentType: "application/octet-stream"; // Default for SFTP
            contentLength: number;
            contentOffset: number;
            blobType: "BlockBlob";
            url: string;
            sequencer: string;
            identity: string; // SFTP local user used for authentication
            storageDiagnostics?: {
                batchId: string;
                };
            };
        dataVersion: "3"; // Version 3 for SFTP events
        metadataVersion: "1";
    }
    """

    pass


type TriggerEvents = HttpTriggerEvent | GraphMessageEvent | StorageSftpEvent


class UnifiedEventWrapper(Base):
    """
    // Unified Event Wrapper for Azure Function Processing
    export interface UnifiedEventWrapper {
        organizationId: string;
        sourceType: "graph-message" | "storage-blob" | "http-direct";
        originalEvent: GraphMessageEvent | StorageBlobEvent | HttpTriggerEvent;
        extractedMetadata: {
            subject?: string;    // Email subject or file name
            sender?: string;     // Email sender or SFTP user
            timestamp: string;
            contentType?: string;
            size?: number;
            recipients?: string[];  // For emails
            path?: string;         // For storage/HTTP
        };
    }
    """

    organization_id: str
    source_type: SourceType
    original_event: TriggerEvents
    extracted_metadata: dict


class MatchingRule(Base):
    field: str  # JSONPath expression (e.g., "$.data.resourceData.Subject")
    operator: MatchingRuleOperator
    value: str
    case_sensitive: Optional[bool] = False


class TriggerRule(Base):
    """
    // Trigger DB Schema
    export interface TriggerRule {
        triggerId: string;
        organizationId: string;
        workflowId: string;
        eventSource: "graph-message" | "storage-sftp" | "http-direct";
        eventType?: string; // e.g., "Microsoft.Graph.MessageCreated"
        matchingRules: {
            field: string; // JSONPath expression (e.g., "$.data.resourceData.Subject")
            operator: "equals" | "contains" | "regex" | "startsWith" | "endsWith";
            value: string;
            caseSensitive?: boolean;
        }[];
        filters?: {
            subjectPrefix?: string;  // For Event Grid subject filtering
            subjectSuffix?: string;
        };
        priority: number;
        enabled: boolean;
        createdAt: string;
        updatedAt: string;
    }
    """

    trigger_id: str
    organization_id: str
    workflow_id: str | UUID
    # config_id: str | UUID
    event_source: SourceType
    event_type: Optional[str] = None
    matching_rules: list[MatchingRule]
    filters: Optional[dict] = None
    priority: int
    enabled: bool = True
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class FunctionContext(Base):
    invocation_id: str
    function_name: str
    trigger_type: Literal["EventGrid", "Http"]


class PlatformWorkflowInput(Base):
    """
    // Platform Workflow Input
    export interface PlatformWorkflowInput {
        organizationId: string;
        event: UnifiedEventWrapper;
        correlationId: string;
        functionContext: {
            invocationId: string;
            functionName: string;
            triggerType: "EventGrid" | "Http";
        };
    }
    """

    organization_id: str
    event: UnifiedEventWrapper
    correlation_id: str
    function_context: FunctionContext


class EncoreRunWorkflowInput(Base):
    """
    Input for EncoreRunWorkflow execution.
    Contains the specific workflow configuration that triggered this execution.
    Can be used for both scheduled workflows and direct flow execution.
    """

    flow_id: str
    configuration_id: str | None = None
    organization_id: str | None = None
    variables: dict | None = None
