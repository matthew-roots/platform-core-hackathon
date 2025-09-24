"""
Reference:
https://rootsautomation.atlassian.net/wiki/spaces/pv2/pages/3453321218/RFC+TDD+Trigger+Service
"""

from enum import Enum
from http import HTTPMethod
from typing import Literal
from uuid import UUID

from pydantic import Base64Bytes, BaseModel, Field, field_validator


def to_camel_case(string: str) -> str:
    parts = string.split("_")
    return parts[0] + "".join(word.capitalize() for word in parts[1:])


class SourceType(str, Enum):
    GRAPH_MESSAGE = "GRAPH_MESSAGE"
    STORAGE_BLOB = "STORAGE_BLOB"
    HTTP_DIRECT = "HTTP_DIRECT"


class Identity(BaseModel):
    type: str
    id: str


class Base(BaseModel):
    model_config = {
        "alias_generator": to_camel_case,
        "validate_by_name": True,
    }


class EventBaseModel(Base):
    pass


class EmailAddress(BaseModel):
    name: str = Field(..., alias="Name")
    address: str = Field(..., alias="Address")


class EmailRecipient(BaseModel):
    email_address: EmailAddress = Field(..., alias="EmailAddress")


class FromRecipient(BaseModel):
    email_address: EmailAddress = Field(..., alias="EmailAddress")


class ResourceData(BaseModel):
    id: str = Field(..., alias="Id")
    odata_etag: str = Field(..., alias="@odata.etag")
    odata_id: str = Field(..., alias="@odata.id")
    odata_type: str = Field(..., alias="@odata.type")
    subject: str | None = Field(None, alias="Subject")
    body_preview: str | None = Field(None, alias="BodyPreview")
    from_recipient: FromRecipient | None = Field(None, alias="From")
    to_recipients: list[EmailRecipient] | None = Field(None, alias="ToRecipients")
    received_date_time: str | None = Field(None, alias="ReceivedDateTime")
    has_attachments: bool | None = Field(None, alias="HasAttachments")


class GraphMessageData(BaseModel):
    odata_type: str = Field(..., alias="@odata.type")
    id: str | None = Field(..., alias="Id")
    subscription_expiration_date_time: str = Field(
        ..., alias="SubscriptionExpirationDateTime"
    )
    change_type: Literal["created", "updated", "deleted"] = Field(
        ..., alias="ChangeType"
    )
    subscription_id: str = Field(..., alias="subscriptionId")
    resource: str
    client_state: str | None = Field(None, alias="clientState")
    organization_id: str = Field(..., alias="organizationId")
    resource_data: ResourceData = Field(..., alias="resourceData")


class TestEvent(EventBaseModel):
    pass


class GraphMessageEvent(EventBaseModel):
    """
    Microsoft Graph Message Event (Email) - Event Grid Schema
    Source: https://learn.microsoft.com/en-us/azure/event-grid/outlook-events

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

    id: str
    topic: str  # /organizations/{organization-id}/applications/{app-id}
    subject: str  # Users/{user-id}/Messages/{message-id}
    event_type: Literal[
        "Microsoft.Graph.MessageCreated",
        "Microsoft.Graph.MessageUpdated",
        "Microsoft.Graph.MessageDeleted",
    ] = Field(..., alias="eventType")
    event_time: str = Field(..., alias="eventTime")
    data: GraphMessageData
    data_version: str = Field(..., alias="dataVersion")
    metadata_version: str = Field(..., alias="metadataVersion")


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
    body: Base64Bytes | None = None
    query: dict | None = Field(..., default_factory=dict)
    params: dict | None = Field(..., default_factory=dict)
    identities: list[Identity] | None = Field(..., default_factory=list)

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


class StorageDiagnostics(BaseModel):
    batch_id: str = Field(..., alias="batchId")


class StorageSftpData(BaseModel):
    api: Literal["SftpCreate", "SftpWrite", "SftpCommit", "SftpRename", "SftpRemove"]
    request_id: str = Field(..., alias="requestId")
    e_tag: str = Field(..., alias="eTag")
    content_type: str = Field(
        ..., alias="contentType"
    )  # Default for SFTP: "application/octet-stream"
    content_length: int = Field(..., alias="contentLength")
    content_offset: int = Field(..., alias="contentOffset")
    blob_type: Literal["BlockBlob"] = Field(..., alias="blobType")
    url: str
    sequencer: str
    identity: str  # SFTP local user used for authentication
    storage_diagnostics: StorageDiagnostics | None = Field(
        None, alias="storageDiagnostics"
    )


class StorageSftpEvent(EventBaseModel):
    """
    Azure Storage SFTP Event - Event Grid Schema
    Source: https://learn.microsoft.com/en-us/azure/event-grid/event-schema-blob-storage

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

    id: str
    topic: str  # /subscriptions/{sub-id}/resourceGroups/{rg}/providers/Microsoft.Storage/storageAccounts/{account}
    subject: str  # /blobServices/default/containers/{container}/blobs/{filename}
    event_type: Literal[
        "Microsoft.Storage.BlobCreated",
        "Microsoft.Storage.BlobDeleted",
        "Microsoft.Storage.BlobRenamed",
    ] = Field(..., alias="eventType")
    event_time: str = Field(..., alias="eventTime")
    data: StorageSftpData
    data_version: Literal["3"] = Field(
        ..., alias="dataVersion"
    )  # Version 3 for SFTP events
    metadata_version: Literal["1"] = Field(..., alias="metadataVersion")


TriggerEvents = TestEvent | HttpTriggerEvent | GraphMessageEvent | StorageSftpEvent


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
    operator: Literal["equals", "contains", "regex", "startsWith", "endsWith"]
    value: str
    case_sensitive: bool | None = False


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
    event_type: str | None = None
    matching_rules: list[MatchingRule]
    filters: dict | None = None
    priority: int
    enabled: bool = True
    created_at: str | None = None
    updated_at: str | None = None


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


class RequestParams(BaseModel):
    organization_id: str = Field(..., alias="organizationId")
    correlation_id: str = Field(..., alias="correlationId")
    function_name: str = Field(..., alias="functionName")


type WorkflowTriggerEvents = GraphMessageEvent | StorageSftpEvent | HttpTriggerEvent
