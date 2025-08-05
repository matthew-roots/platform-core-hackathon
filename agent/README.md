## Agent

### Setup

Install `uv`
```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

Create virtual environment
```bash
uv venv
```
This will create a virtual environment using `python3.13`

Activate the virtual environment
```bash
source .venv/bin/activate
```

Install Python dependencies
```bash
uv pip install -r agent/requirements.txt -r agent/requirements-dev.txt
```

### Samples
To run the workflow starter
```bash
python -m agent.worker.starter
```

To run the worker to execute the workflow tasks
```bash
python -m agent.worker.run
```
