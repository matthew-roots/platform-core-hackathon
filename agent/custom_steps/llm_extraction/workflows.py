from typing import Any
from datetime import timedelta
from temporalio import workflow

# Import activity, passing it through the sandbox without reloading the module
with workflow.unsafe.imports_passed_through():
    from custom_steps.classes import ModuleWorkflow
    from custom_steps.llm_extraction.activities import (
        download_ocr_json,
        extract_with_llm,
    )


@workflow.defn
class LLMExtractionWorkflow(ModuleWorkflow):
    task_queue: str = "extraction-task-queue"

    @workflow.run
    async def run(self, args: dict[str, Any]) -> dict:
        json_files = args.get("json_files", [])
        prompt = args.get("prompt", "")
        fields = args.get("fields", [])

        if not json_files:
            raise ValueError("No JSON files provided")

        # TODO: Fix error propagation
        # if not prompt:
        #     raise ValueError("No prompt provided")
        # if not fields:
        #     raise ValueError("No fields provided")

        # Download and concatenate all JSON files into a single document
        document_text = await workflow.execute_activity(
            download_ocr_json,
            json_files,
            start_to_close_timeout=timedelta(seconds=60),
        )

        # Extract data using LLM with the combined document text
        extracted_data = await workflow.execute_activity(
            extract_with_llm,
            {"json_data": document_text, "prompt": prompt, "fields": fields},
            start_to_close_timeout=timedelta(seconds=180),
        )

        return {"extracted_data": extracted_data}
