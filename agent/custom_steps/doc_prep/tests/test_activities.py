import pytest

from custom_steps.docproc.activities import run_ocr


@pytest.mark.asyncio
async def test_run_ocr():
    result = await run_ocr("test.pdf")
    assert result == {"words": [], "lines": []}
