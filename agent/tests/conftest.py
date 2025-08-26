import json
from pathlib import Path

import pytest


@pytest.fixture
def swf_schema():
    schema_path = Path("../shared/schemas/serverlessworkflow/v1.0.0/schema.json")
    schema = json.loads(schema_path.read_text())
    return schema
