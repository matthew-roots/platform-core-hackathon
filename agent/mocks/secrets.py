import hashlib
import os

from azure.data.tables.aio import TableClient
from azure.core.exceptions import ResourceExistsError, ResourceNotFoundError
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad


class MockSecretService:
    """Mock secret service for testing purposes."""

    def __init__(self, key: str = None):
        if key is None:
            from dotenv import load_dotenv

            load_dotenv()
            key = os.getenv("SECRET_SERVICE_PASSWORD", "1r2o3o4t5s6a7i8")
        self.__encryption_key = hashlib.sha256(key.encode()).digest()
        self.__table_client = TableClient.from_connection_string(
            conn_str=os.getenv(
                "AZURE_STORAGE_CONNECTION_STRING", "UseDevelopmentStorage=true"
            ),
            table_name="secrets",
        )

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_value, traceback):
        await self.__table_client.close()
        self.__table_client = None

    def _encrypt(self, value: str) -> str:
        """Encrypt using AES-256"""
        cipher = AES.new(self.__encryption_key, AES.MODE_CBC)  # Using CBC mode
        ciphertext = cipher.encrypt(pad(value.encode(), AES.block_size))
        return cipher.iv + ciphertext

    def _decrypt(self, value: str) -> str:
        """Decrypt using AES-256"""
        iv = value[: AES.block_size]
        ct = value[AES.block_size :]
        cipher = AES.new(self.__encryption_key, AES.MODE_CBC, iv)
        decrypted = unpad(cipher.decrypt(ct), AES.block_size)
        return decrypted.decode()

    async def set_secret(self, namespace: str, key: str, value: str) -> None:
        """Set a secret value."""
        encrypted_value = self._encrypt(value)
        try:
            entity = {
                "PartitionKey": namespace,
                "RowKey": key,
                "Value": encrypted_value,
            }
            await self.__table_client.upsert_entity(entity=entity)
        except ResourceExistsError:
            return

    async def get_secret(self, namespace: str, key: str) -> str:
        """Get a secret value."""
        try:
            entity = await self.__table_client.get_entity(
                row_key=key, partition_key=namespace
            )
            return self._decrypt(entity.get("Value"))
        except ResourceNotFoundError:
            return

    async def delete_secret(self, namespace: str, key: str) -> None:
        """Delete a secret value."""
        try:
            await self.__table_client.delete_entity(
                row_key=key, partition_key=namespace
            )
        except ResourceNotFoundError:
            return


async def main():
    # Example usage
    from uuid import uuid4

    random_secret = str(uuid4())
    async with MockSecretService() as secret_service:
        my_secret = "1234567890abcdef"
        my_namespace = "default"
        await secret_service.set_secret(my_namespace, "API_KEY", my_secret)
        assert await secret_service.get_secret(my_namespace, "API_KEY") == my_secret
        await secret_service.delete_secret(my_namespace, "API_KEY")
        assert await secret_service.get_secret(my_namespace, "API_KEY") is None
        await secret_service.set_secret(my_namespace, "RANDOM_SECRET", random_secret)
        assert (
            await secret_service.get_secret(my_namespace, "RANDOM_SECRET")
            == random_secret
        )
        assert (
            await secret_service.get_secret("invalid_namespace", "RANDOM_SECRET")
            is None
        )


if __name__ == "__main__":
    import asyncio

    asyncio.run(main())
