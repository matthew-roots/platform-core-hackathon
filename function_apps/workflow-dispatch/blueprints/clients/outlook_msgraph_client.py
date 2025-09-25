import os
from azure.identity.aio import ClientSecretCredential
from msgraph import GraphServiceClient
from msgraph.generated.models.message import Message
from msgraph.generated.users.users_request_builder import UsersRequestBuilder
from msgraph.generated.users.item.messages.messages_request_builder import (
    MessagesRequestBuilder,
)


_client: GraphServiceClient | None = None


def get_client() -> GraphServiceClient:
    global _client

    if _client is None:
        tenant_id = os.getenv("MSGRAPH_TENANT_ID")
        client_id = os.getenv("MSGRAPH_CLIENT_ID")
        client_secret = os.getenv("MSGRAPH_CLIENT_SECRET")
        credentials = ClientSecretCredential(tenant_id, client_id, client_secret)
        scopes = os.getenv(
            "MSGRAPH_SCOPES", "https://graph.microsoft.com/.default"
        ).split(";")
        _client = GraphServiceClient(credentials=credentials, scopes=scopes)

    return _client


def get_user_builder(user_id: str) -> UsersRequestBuilder:
    return get_client().users.by_user_id(user_id)


async def get_inbox_messages(user_id: str) -> list[Message]:
    query_params = MessagesRequestBuilder.MessagesRequestBuilderGetQueryParameters(
        filter="isRead eq false"
    )
    request_config = (
        MessagesRequestBuilder.MessagesRequestBuilderGetRequestConfiguration(
            query_parameters=query_params
        )
    )

    inbox = (
        await get_user_builder(user_id)
        .mail_folders.by_mail_folder_id("inbox")
        .messages.get(request_configuration=request_config)
    )

    return inbox.value


async def mark_message_as_read(user_id: str, message_id: str) -> None:
    await (
        get_user_builder(user_id)
        .messages.by_message_id(message_id)
        .patch(Message(is_read=True))
    )
