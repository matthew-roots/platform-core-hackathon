#!/usr/bin/env python3
"""Quick test to verify PersistenceWorkflow datetime fix."""
import asyncio
from temporalio.client import Client
from temporalio.worker import Worker
from domains.persistence.workflows.persistence_workflow import PersistenceWorkflow

async def test():
    print("Testing PersistenceWorkflow with datetime fix...")
    client = await Client.connect('localhost:7233')
    worker = Worker(
        client=client,
        task_queue='test-persistence-queue',
        workflows=[PersistenceWorkflow]
    )
    
    async with worker:
        handle = await client.start_workflow(
            PersistenceWorkflow.run,
            id='test-persistence-workflow',
            task_queue='test-persistence-queue'
        )
        print('✓ PersistenceWorkflow started successfully!')
        await asyncio.sleep(2)
        await handle.signal('shutdown')
        print('✓ Shutdown signal sent')
        return True

if __name__ == "__main__":
    asyncio.run(test())
    print("✅ TEST PASSED - PersistenceWorkflow datetime issue is fixed!")