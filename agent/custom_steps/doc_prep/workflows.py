from typing import Any
import asyncio

from datetime import timedelta
from temporalio import workflow

# Import activity, passing it through the sandbox without reloading the module
with workflow.unsafe.imports_passed_through():
    from custom_steps.classes import ModuleWorkflow
    from custom_steps.doc_prep.activities import split_pdf, run_ocr


@workflow.defn
class DocPrepWorkflow(ModuleWorkflow):
    task_queue: str = "docprep-task-queue"

    @workflow.run
    async def run(self, args: dict[str, Any]) -> dict:
        blob_url = args.get("file")

        # Split PDF into pages (includes download and validation)
        page_urls = await workflow.execute_activity(
            split_pdf, blob_url, start_to_close_timeout=timedelta(seconds=60)
        )

        # Create parallel OCR tasks for each page
        ocr_tasks = []
        for page_url in page_urls:
            task = workflow.execute_activity(
                run_ocr, page_url, start_to_close_timeout=timedelta(seconds=120)
            )
            ocr_tasks.append(task)

        # Execute all OCR operations in parallel
        json_urls = await asyncio.gather(*ocr_tasks)

        return {"json_files": json_urls}
