"""
Document Processing Workflow for Temporal.

This workflow handles the complete document processing pipeline:
1. Split files (emails into content + attachments, other files as-is)
2. Split PDF files into individual pages
3. Run OCR on each page in parallel
4. Return organized OCR results preserving file groupings
"""

import asyncio
from datetime import timedelta

from temporalio import workflow

# Import activity, passing it through the sandbox without reloading the module
with workflow.unsafe.imports_passed_through():
    from custom_steps.classes import ModuleWorkflow
    from custom_steps.doc_prep.file_preparations import split_file
    from custom_steps.doc_prep.ocr_preparations import split_pages, run_ocr


@workflow.defn
class UnpackWorkflow(ModuleWorkflow):
    """Unpacks files from containers (emails, archives, etc.) into individual files."""

    task_queue: str = "docprep-task-queue"

    @workflow.run
    async def run(self, args: dict) -> dict[str, list]:
        """
        Execute file unpacking workflow.

        Args:
            args: Workflow arguments containing 'file' key with blob URL

        Returns:
            List of file data objects with publicUrl and other metadata
        """
        blob_url = args.get("file")
        if not blob_url:
            raise ValueError("Missing required 'file' parameter in workflow args")

        unpacked_files = await workflow.execute_activity(
            split_file, blob_url, start_to_close_timeout=timedelta(seconds=180)
        )
        return {"unpacked_files": unpacked_files}


@workflow.defn
class OCRWorkflow(ModuleWorkflow):
    """Processes individual files through PDF splitting and OCR."""

    task_queue: str = "docprep-task-queue"

    @workflow.run
    async def run(self, args: dict) -> dict:
        """
        Execute OCR workflow on a single file.

        Args:
            args: Workflow arguments containing 'file_url' key

        Returns:
            List of OCR results for all pages of the file
        """

        file_url = args.get("file_url")
        if not file_url:
            raise ValueError("Missing required 'file_url' parameter in workflow args")

        # Split document into pages
        page_urls = await workflow.execute_activity(
            split_pages, file_url, start_to_close_timeout=timedelta(seconds=120)
        )

        # Run OCR on all pages in parallel
        ocr_tasks = []
        for page_url in page_urls:
            task = workflow.execute_activity(
                run_ocr, page_url, start_to_close_timeout=timedelta(seconds=120)
            )
            ocr_tasks.append(task)

        ocr_results = await asyncio.gather(*ocr_tasks)
        return {"ocr_results": ocr_results}
