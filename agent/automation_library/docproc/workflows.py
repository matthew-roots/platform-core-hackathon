from typing import Any

from datetime import timedelta
from temporalio import workflow

# Import activity, passing it through the sandbox without reloading the module
with workflow.unsafe.imports_passed_through():
    from automation_library.classes import ModuleWorkflow
    from automation_library.docproc.activities import run_ocr


@workflow.defn
class DocProcWorkflow(ModuleWorkflow):
    task_queue: str = "docproc-task-queue"

    @workflow.run
    async def run(self, args: dict[str, Any]) -> dict:
        file = args.get("file")
        return await workflow.execute_activity(
            run_ocr, file, start_to_close_timeout=timedelta(seconds=5)
        )
