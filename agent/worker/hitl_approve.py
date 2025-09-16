import asyncio
import sys
import logging
from worker.client import get_temporal_client

# Configure logging
logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)


async def main(workflow_id: str, approval_code: str) -> None:
    client = await get_temporal_client()
    handle = client.get_workflow_handle(workflow_id=workflow_id)

    # Pass approval_code with the signal
    await handle.signal("hitl_approve", approval_code)
    logger.info(
        f"Sent hitl_approve signal to workflow {workflow_id} with approval_code={approval_code}"
    )


if __name__ == "__main__":
    if len(sys.argv) != 3:
        logger.error(f"Usage: python {sys.argv[0]} <workflow_id> <approval_code>")
        sys.exit(1)

    workflow_id = sys.argv[1]
    approval_code = sys.argv[2]
    asyncio.run(main(workflow_id, approval_code))
