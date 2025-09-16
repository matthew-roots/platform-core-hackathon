from custom_steps.doc_prep.workflows import UnpackWorkflow, OCRWorkflow
from custom_steps.llm_extraction.workflows import LLMExtractionWorkflow


MODULE_MANIFEST = {
    "unpack:1.0.0": UnpackWorkflow,
    "ocr:1.0.0": OCRWorkflow,
    "llm_extraction:1.0.0": LLMExtractionWorkflow,
}

__all__ = [
    "MODULE_MANIFEST",
]
