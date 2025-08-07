import os


class MockSecretService:
    """Mock secret service for testing purposes."""

    def __init__(self):
        from dotenv import load_dotenv

        assert load_dotenv()
        self.secrets = {}
        self.secrets.update(os.environ)

    def set_secret(self, key: str, value: str) -> None:
        """Set a secret value."""
        self.secrets[key] = value

    def get_secret(self, key: str) -> str:
        """Get a secret value."""
        return self.secrets.get(key)

    def delete_secret(self, key: str) -> None:
        """Delete a secret value."""
        if key in self.secrets:
            del self.secrets[key]


if __name__ == "__main__":
    # Example usage
    from uuid import uuid4

    random_secret = str(uuid4())
    os.environ["RANDOM_SECRET"] = random_secret
    secret_service = MockSecretService()
    my_secret = "1234567890abcdef"
    assert secret_service.get_secret("API_KEY") is None
    secret_service.set_secret("API_KEY", my_secret)
    assert secret_service.get_secret("API_KEY") == my_secret
    secret_service.delete_secret("API_KEY")
    assert secret_service.get_secret("API_KEY") is None
    assert secret_service.get_secret("RANDOM_SECRET") == random_secret
