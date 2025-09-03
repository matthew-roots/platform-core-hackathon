from temporalio import activity


@activity.defn
async def run_ocr(file: str) -> dict:
    return {"words": [], "lines": []}
