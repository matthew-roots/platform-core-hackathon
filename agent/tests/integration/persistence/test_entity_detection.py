"""
Integration tests for entity detection in the persistence layer.

Tests the EntityDetector class and its ability to find entities at
the correct nesting levels according to the specification.
"""

import asyncio
import pytest
from datetime import timedelta
from typing import Dict, Any, List

from temporalio import workflow
from temporalio.client import Client
from temporalio.testing import WorkflowEnvironment

from core.base_worker import create_persistence_enabled_worker
from core.interceptors.persistence_interceptor import EntityDetector


class TestEntityDetector:
    """Unit tests for the EntityDetector class."""
    
    def setup_method(self):
        """Set up test fixtures."""
        self.detector = EntityDetector()
    
    def test_detect_top_level_entities(self):
        """Test detection of entities at the top level."""
        data = {
            "items": [
                {"id": "item-1", "name": "Test Item"},
                {"id": "item-2", "name": "Another Item"}
            ],
            "documents": [
                {"id": "doc-1", "title": "Test Doc"}
            ],
            "fields": [
                {"id": "field-1", "key": "test", "value": "value"}
            ],
            "other_data": "ignored"
        }
        
        result = self.detector.detect_entities(data, {})
        
        assert result.total_count == 4
        assert result.entity_counts["items"] == 2
        assert result.entity_counts["documents"] == 1
        assert result.entity_counts["fields"] == 1
        
        # Check entity data
        items = [e for e in result.entities if e["entity_type"] == "items"]
        assert len(items) == 2
        assert items[0]["data"]["id"] == "item-1"
    
    def test_detect_nested_documents_in_items(self):
        """Test detection of documents nested in items."""
        data = {
            "items": [
                {
                    "id": "item-1",
                    "documents": [
                        {"id": "doc-1", "title": "Nested Doc 1"},
                        {"id": "doc-2", "title": "Nested Doc 2"}
                    ]
                }
            ]
        }
        
        result = self.detector.detect_entities(data, {})
        
        assert result.total_count == 3  # 1 item + 2 documents
        assert result.entity_counts["items"] == 1
        assert result.entity_counts["documents"] == 2
        
        # Check relationships
        assert len(result.relationships) == 2
        assert all(r["parent_type"] == "items" for r in result.relationships)
        assert all(r["child_type"] == "documents" for r in result.relationships)
    
    def test_detect_nested_fields_in_documents(self):
        """Test detection of fields nested in documents."""
        data = {
            "documents": [
                {
                    "id": "doc-1",
                    "fields": [
                        {"id": "field-1", "key": "author", "value": "John"},
                        {"id": "field-2", "key": "date", "value": "2024"}
                    ]
                }
            ],
            "items": [
                {
                    "id": "item-1",
                    "fields": [
                        {"id": "field-3", "key": "status", "value": "active"}
                    ]
                }
            ]
        }
        
        result = self.detector.detect_entities(data, {})
        
        assert result.total_count == 5  # 1 doc + 1 item + 3 fields
        assert result.entity_counts["documents"] == 1
        assert result.entity_counts["items"] == 1
        assert result.entity_counts["fields"] == 3
        
        # Check relationships
        doc_field_rels = [r for r in result.relationships if r["parent_type"] == "documents"]
        assert len(doc_field_rels) == 2
        
        item_field_rels = [r for r in result.relationships if r["parent_type"] == "items"]
        assert len(item_field_rels) == 1
    
    def test_ignore_deeply_nested_entities(self):
        """Test that deeply nested entities (beyond allowed levels) are ignored."""
        data = {
            "items": [
                {
                    "id": "item-1",
                    "documents": [
                        {
                            "id": "doc-1",
                            "fields": [
                                {
                                    "id": "field-1",
                                    "key": "test",
                                    # These should be IGNORED (too deep)
                                    "items": [{"id": "deep-item", "name": "Should be ignored"}],
                                    "documents": [{"id": "deep-doc", "title": "Should be ignored"}],
                                    "fields": [{"id": "deep-field", "key": "ignored", "value": "yes"}]
                                }
                            ]
                        }
                    ]
                }
            ]
        }
        
        result = self.detector.detect_entities(data, {})
        
        # Should only detect: 1 item, 1 document, 1 field
        assert result.total_count == 3
        assert result.entity_counts["items"] == 1
        assert result.entity_counts["documents"] == 1
        assert result.entity_counts["fields"] == 1
        
        # Verify the deeply nested entities were not detected
        all_ids = [e["data"].get("id") for e in result.entities]
        assert "deep-item" not in all_ids
        assert "deep-doc" not in all_ids
        assert "deep-field" not in all_ids
    
    def test_ignore_non_list_entity_fields(self):
        """Test that entity keys that are not lists are ignored."""
        data = {
            "items": {"id": "not-a-list", "should": "be-ignored"},  # Not a list
            "documents": "also-not-a-list",  # Not a list
            "fields": [  # Valid list
                {"id": "field-1", "key": "test", "value": "value"}
            ]
        }
        
        result = self.detector.detect_entities(data, {})
        
        # Should only detect the valid fields list
        assert result.total_count == 1
        assert result.entity_counts["fields"] == 1
        assert result.entity_counts.get("items", 0) == 0
        assert result.entity_counts.get("documents", 0) == 0
    
    def test_handle_empty_data(self):
        """Test handling of empty or None data."""
        # Empty dict
        result = self.detector.detect_entities({}, {})
        assert result.total_count == 0
        
        # None
        result = self.detector.detect_entities(None, {})
        assert result.total_count == 0
        
        # Empty lists
        result = self.detector.detect_entities({"items": [], "documents": [], "fields": []}, {})
        assert result.total_count == 0
    
    def test_complex_nested_structure(self):
        """Test a complex real-world nested structure."""
        data = {
            "workflow_id": "test-123",
            "items": [
                {
                    "id": "invoice-1",
                    "type": "invoice",
                    "documents": [
                        {
                            "id": "pdf-1",
                            "type": "pdf",
                            "pages": 3,
                            "fields": [
                                {"id": "f-1", "key": "invoice_number", "value": "INV-001"},
                                {"id": "f-2", "key": "amount", "value": "1000.00"}
                            ]
                        },
                        {
                            "id": "pdf-2",
                            "type": "attachment",
                            "fields": [
                                {"id": "f-3", "key": "attachment_type", "value": "receipt"}
                            ]
                        }
                    ],
                    "fields": [
                        {"id": "f-4", "key": "customer", "value": "ACME Corp"},
                        {"id": "f-5", "key": "status", "value": "pending"}
                    ]
                },
                {
                    "id": "invoice-2",
                    "type": "invoice",
                    "fields": [
                        {"id": "f-6", "key": "invoice_number", "value": "INV-002"}
                    ]
                }
            ],
            "documents": [
                {
                    "id": "summary-doc",
                    "type": "summary",
                    "fields": [
                        {"id": "f-7", "key": "total_invoices", "value": "2"}
                    ]
                }
            ],
            "fields": [
                {"id": "f-8", "key": "batch_id", "value": "BATCH-001"},
                {"id": "f-9", "key": "processed_date", "value": "2024-01-01"}
            ],
            "metadata": {
                "items": [{"should": "be ignored - not at correct level"}]
            }
        }
        
        result = self.detector.detect_entities(data, {})
        
        # Count expected entities:
        # Items: 2 (invoice-1, invoice-2)
        # Documents: 3 (pdf-1, pdf-2, summary-doc)
        # Fields: 9 (f-1 through f-9)
        assert result.total_count == 14
        assert result.entity_counts["items"] == 2
        assert result.entity_counts["documents"] == 3
        assert result.entity_counts["fields"] == 9
        
        # Verify relationships
        # invoice-1 -> pdf-1, pdf-2 (2 relationships)
        # invoice-1 -> f-4, f-5 (2 relationships)
        # invoice-2 -> f-6 (1 relationship)
        # pdf-1 -> f-1, f-2 (2 relationships)
        # pdf-2 -> f-3 (1 relationship)
        # summary-doc -> f-7 (1 relationship)
        assert len(result.relationships) == 9


@workflow.defn
class EntityTestWorkflow:
    """Workflow for testing entity detection in integration tests."""
    
    @workflow.run
    async def run(self, test_case: str) -> Dict[str, Any]:
        """Return different entity structures based on test case."""
        
        if test_case == "simple":
            return {
                "items": [{"id": "item-1", "name": "Simple Item"}],
                "documents": [{"id": "doc-1", "title": "Simple Doc"}],
                "fields": [{"id": "field-1", "key": "test", "value": "simple"}]
            }
        
        elif test_case == "nested":
            return {
                "items": [
                    {
                        "id": "item-1",
                        "documents": [
                            {
                                "id": "doc-1",
                                "fields": [
                                    {"id": "field-1", "key": "nested", "value": "yes"}
                                ]
                            }
                        ],
                        "fields": [
                            {"id": "field-2", "key": "item_field", "value": "test"}
                        ]
                    }
                ]
            }
        
        elif test_case == "no_entities":
            return {
                "status": "success",
                "data": "This has no entity keys",
                "result": {"nested": {"data": "also no entities"}}
            }
        
        else:
            return {}


@workflow.defn
class EntityCollectorWorkflow:
    """Workflow that collects entity detection results."""
    
    def __init__(self):
        self.entity_batches: List[Dict[str, Any]] = []
        self.done = False
    
    @workflow.run
    async def run(self) -> Dict[str, Any]:
        """Collect and return entity detection results."""
        await workflow.wait_condition(lambda: self.done)
        
        # Analyze collected entities
        total_entities = 0
        entity_types = {}
        relationship_count = 0
        
        for batch in self.entity_batches:
            total_entities += batch.get('total_count', 0)
            
            for entity_type, count in batch.get('entity_counts', {}).items():
                entity_types[entity_type] = entity_types.get(entity_type, 0) + count
            
            relationship_count += len(batch.get('relationships', []))
        
        return {
            "batches": len(self.entity_batches),
            "total_entities": total_entities,
            "entity_types": entity_types,
            "relationship_count": relationship_count,
            "raw_batches": self.entity_batches
        }
    
    @workflow.signal
    async def persist_entities(self, data: Dict[str, Any]) -> None:
        """Receive entity detection results."""
        self.entity_batches.append(data)
    
    @workflow.signal
    async def track_lifecycle(self, data: Dict[str, Any]) -> None:
        """Ignore lifecycle events for this test."""
        pass
    
    @workflow.signal
    async def complete(self) -> None:
        """Mark as complete."""
        self.done = True


@pytest.mark.asyncio
async def test_entity_detection_integration():
    """Integration test for entity detection through the full workflow."""
    async with await WorkflowEnvironment.start_time_skipping() as env:
        client = env.client
        
        # Create worker with entity detection enabled
        worker = create_persistence_enabled_worker(
            client=client,
            task_queue="entity-test-queue",
            workflows=[EntityTestWorkflow, EntityCollectorWorkflow],
            activities=[],
            persistence_workflow_id="entity-collector",
            enable_entity_detection=True,
            enable_lifecycle_tracking=False,  # Focus on entity detection
        )
        
        # Start worker and workflows in the right order
        async with worker:
            # Start collector
            collector_handle = await client.start_workflow(
                EntityCollectorWorkflow.run,
                id="entity-collector",
                task_queue="entity-test-queue",
            )
            
            # Test simple entity structure
            handle = await client.start_workflow(
                EntityTestWorkflow.run,
                "simple",
                id="entity-test-simple",
                task_queue="entity-test-queue",
            )
            await handle.result()
            
            # Test nested entity structure
            handle = await client.start_workflow(
                EntityTestWorkflow.run,
                "nested",
                id="entity-test-nested",
                task_queue="entity-test-queue",
            )
            await handle.result()
            
            # Test no entities
            handle = await client.start_workflow(
                EntityTestWorkflow.run,
                "no_entities",
                id="entity-test-none",
                task_queue="entity-test-queue",
            )
            await handle.result()
            
            # Give time for signals
            await asyncio.sleep(0.5)
            
            # Get results
            await collector_handle.signal("complete")
            results = await collector_handle.result()
            
            # Verify detection results
            assert results["batches"] == 3, "Should have 3 batches (one per workflow)"
            
            # Simple case: 3 entities (1 item, 1 doc, 1 field)
            # Nested case: 4 entities (1 item, 1 doc, 2 fields)
            # No entities case: 0 entities
            assert results["total_entities"] == 7, f"Expected 7 total entities, got {results['total_entities']}"
            
            assert results["entity_types"]["items"] == 2
            assert results["entity_types"]["documents"] == 2
            assert results["entity_types"]["fields"] == 3
            
            # Nested case should have relationships
            assert results["relationship_count"] > 0, "Should have parent-child relationships"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])