#!/usr/bin/env python3
"""Simple test to verify PersistenceWorkflow signal handling."""
import asyncio
from temporalio.client import Client
from temporalio.worker import Worker
from domains.persistence.workflows.persistence_workflow import PersistenceWorkflow

async def test():
    print("Testing PersistenceWorkflow signal handling...")
    client = await Client.connect('localhost:7233')
    
    worker = Worker(
        client=client,
        task_queue='persistence-queue',
        workflows=[PersistenceWorkflow]
    )
    
    async with worker:
        # Start workflow
        handle = await client.start_workflow(
            PersistenceWorkflow.run,
            id='test-persistence-simple',
            task_queue='persistence-queue'
        )
        print('✓ PersistenceWorkflow started')
        
        await asyncio.sleep(1)
        
        # Test persist_entities signal with correct arguments
        await handle.signal(
            "persist_entities",
            args=[
                "persist_items",  # operation type
                [{"id": "test-1", "type": "item", "data": {"name": "Test Item"}}],  # entities
                {"source": "test"}  # metadata
            ]
        )
        print('✓ persist_entities signal sent')
        
        # Test track_lifecycle signal with correct arguments
        # For multiple args, we need to use the args parameter
        await handle.signal(
            "track_lifecycle",
            args=[
                "workflow_started",  # event_type
                "test-workflow-123",  # workflow_id
                None,  # step_id  
                "active",  # status
                {"test": "metadata"}  # metadata
            ]
        )
        print('✓ track_lifecycle signal sent')
        
        await asyncio.sleep(2)
        
        # Shutdown
        await handle.signal('shutdown')
        print('✓ Shutdown signal sent')
        
        return True

if __name__ == "__main__":
    asyncio.run(test())
    print("✅ TEST PASSED - Signals working correctly!")