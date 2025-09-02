from datetime import timedelta
from temporalio import workflow

# Import activity, passing it through the sandbox without reloading the module
with workflow.unsafe.imports_passed_through():
    from automation_library.docproc.activities import run_ocr


@workflow.defn
class DocProcWorkflow:
    @workflow.run
    async def run(self, file: str) -> dict:
        return await workflow.execute_activity(
            run_ocr, file, start_to_close_timeout=timedelta(seconds=5)
        )
