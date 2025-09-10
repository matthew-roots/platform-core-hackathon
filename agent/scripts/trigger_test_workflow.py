import requests
import argparse


def trigger_doc_workflow(blob_url: str, base_url: str = "http://localhost:4000"):
    """Trigger the doc-prep-workflow via the REST API."""

    # Updated payload structure for new /workflow/execute endpoint
    workflow_payload = {
        "workflowJson": {
            "document": {
                "dsl": "1.0.0",
                "namespace": "default",
                "name": "doc-prep-workflow",
                "version": "1.0.0",
            },
            "do": [
                {
                    "callDocPrep": {
                        "call": "doc_prep:1.0.0",
                        "with": {"file": "${ .blob_url }"},
                        "output": {"as": {"ocr_results": "${ . }"}},
                        "metadata": {"type": "module"},
                    }
                },
                {
                    "callLLMExtraction": {
                        "call": "llm_extraction:1.0.0",
                        "with": {
                            "json_files": "${ .ocr_results.json_files }",
                            "prompt": "Extract the following information from this document",
                            "fields": [
                                {
                                    "key": "date",
                                    "description": "The date of the document",
                                    "field_type": "date",
                                },
                                {
                                    "key": "amount",
                                    "description": "The total amount or value",
                                    "field_type": "number",
                                },
                                {
                                    "key": "vendor",
                                    "description": "The vendor or supplier name",
                                    "field_type": "string",
                                },
                            ],
                        },
                        "output": {"as": {"extraction_results": "${ . }"}},
                        "metadata": {"type": "module"},
                    }
                },
            ],
        },
        "variables": {"blob_url": blob_url},
    }

    try:
        response = requests.post(
            f"{base_url}/workflow/execute",
            json=workflow_payload,
            headers={"Content-Type": "application/json"},
        )
        response.raise_for_status()

        result = response.json()
        print(f"Workflow ID: {result['data']['workflowId']}")
        print(f"Status: {result['data']['status']}")
        return result

    except requests.exceptions.RequestException as e:
        print(f"Error: {e}")
        if hasattr(e, "response") and e.response:
            print(f"Response: {e.response.text}")
        return None


def check_workflow_status(workflow_id: str, base_url: str = "http://localhost:4000"):
    """Check the status of a running workflow."""

    try:
        response = requests.get(f"{base_url}/workflow/{workflow_id}")
        response.raise_for_status()

        result = response.json()
        status = result.get("data", {})

        print(f"Workflow ID: {status.get('workflowId', 'UNKNOWN')}")
        print(f"Status: {status.get('status', 'UNKNOWN')}")

        return result

    except requests.exceptions.RequestException as e:
        print(f"Error: {e}")
        if hasattr(e, "response") and e.response:
            print(f"Response: {e.response.text}")
        return None


def main():
    parser = argparse.ArgumentParser(description="Trigger doc-prep-workflow")

    parser.add_argument(
        "--blob-url",
        type=str,
        default="http://host.docker.internal:10000/devstoreaccount1/uploads/demands_sample.pdf",
        help="URL of the blob/document to process",
    )

    parser.add_argument(
        "--base-url",
        type=str,
        default="http://host.docker.internal:4000",
        help="Base URL of the workflow service",
    )

    parser.add_argument("--status", type=str, help="Check status of a workflow by ID")

    args = parser.parse_args()

    if args.status:
        check_workflow_status(args.status, args.base_url)
    else:
        # Use default blob_url if not provided
        result = trigger_doc_workflow(args.blob_url, args.base_url)
        if result:
            workflow_id = result["data"]["workflowId"]
            print(f"python trigger_test_workflow.py --status {workflow_id}")


if __name__ == "__main__":
    main()
