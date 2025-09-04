import hashlib
import os
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad


class MockSecretService:
    """Mock secret service for testing purposes."""

    _instance = None

    def __new__(cls, *args, **kwargs):
        if cls._instance is None:
            cls._instance = super().__new__(cls, *args, **kwargs)
        return cls._instance

    def __init__(self, key: str = None):
        if key is None:
            from dotenv import load_dotenv

            load_dotenv()
            key = os.getenv("SECRET_SERVICE_PASSWORD", "1r2o3o4t5s6a7i8")
        self.__secrets = {}
        self.__encryption_key = hashlib.sha256(key.encode()).digest()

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

    def set_secret(self, namespace: str, key: str, value: str) -> None:
        """Set a secret value."""
        encrypted_value = self._encrypt(value)
        if namespace not in self.__secrets:
            self.__secrets[namespace] = {key: encrypted_value}
            return
        self.__secrets[namespace][key] = encrypted_value

    def get_secret(self, namespace: str, key: str) -> str:
        """Get a secret value."""
        try:
            return self._decrypt(self.__secrets[namespace][key])
        except KeyError:
            return

    def delete_secret(self, namespace: str, key: str) -> None:
        """Delete a secret value."""
        try:
            del self.__secrets[namespace][key]
        except KeyError:
            return


if __name__ == "__main__":
    # Example usage
    from uuid import uuid4

    random_secret = str(uuid4())
    secret_service = MockSecretService()
    my_secret = "1234567890abcdef"
    my_namespace = "default"
    assert secret_service.get_secret(my_namespace, "API_KEY") is None
    secret_service.set_secret(my_namespace, "API_KEY", my_secret)
    assert secret_service.get_secret(my_namespace, "API_KEY") == my_secret
    secret_service.delete_secret(my_namespace, "API_KEY")
    assert secret_service.get_secret(my_namespace, "API_KEY") is None
    secret_service.set_secret(my_namespace, "RANDOM_SECRET", random_secret)
    assert secret_service.get_secret(my_namespace, "RANDOM_SECRET") == random_secret
    assert secret_service.get_secret("invalid_namespace", "RANDOM_SECRET") is None
