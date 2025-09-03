import pytest

from automation_library.docproc.activities import run_ocr


@pytest.mark.asyncio
async def test_run_ocr():
    result = await run_ocr("test.pdf")
    assert result == {"words": [], "lines": []}
