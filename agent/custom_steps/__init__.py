from dataclasses import dataclass


@dataclass
class ManifestItem:
    workflow: str
    task_queue: str


MODULE_MANIFEST = {
    "unpack:1.0.0": ManifestItem(
        workflow="UnpackWorkflow",
        task_queue="docprep-task-queue",
    ),
    "ocr:1.0.0": ManifestItem(
        workflow="OCRWorkflow",
        task_queue="docprep-task-queue",
    ),
    "llm_extraction:1.0.0": ManifestItem(
        workflow="LLMExtractionWorkflow",
        task_queue="extraction-task-queue",
    ),
}

__all__ = [
    "MODULE_MANIFEST",
]
