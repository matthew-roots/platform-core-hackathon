from custom_steps.doc_prep.workflows import DocPrepWorkflow
from custom_steps.llm_extraction.workflows import LLMExtractionWorkflow


MODULE_MANIFEST = {
    "doc_prep:1.0.0": DocPrepWorkflow,
    "llm_extraction:1.0.0": LLMExtractionWorkflow,
}

__all__ = [
    "MODULE_MANIFEST",
]
