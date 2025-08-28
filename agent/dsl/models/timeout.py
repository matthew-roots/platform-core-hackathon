from pydantic import Field

from .base import ServerlessWorkflowModel
from .duration import Duration


# Timeout Models
class Timeout(ServerlessWorkflowModel):
    """Timeout definition"""

    after: Duration = Field(..., description="The duration after which to timeout")
