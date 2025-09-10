from abc import ABC, abstractmethod
from typing import Any


class ModuleWorkflow(ABC):
    task_queue: str

    @abstractmethod
    async def run(self, args: dict[str, Any]) -> dict:
        pass
