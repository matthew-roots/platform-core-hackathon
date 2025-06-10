import { CosmosClient, CosmosDbDiagnosticLevel } from '@azure/cosmos';
import { getCosmosConfig } from './src/work-item/infrastructure/config/cosmos.config.ts';

async function debugQuery() {
  const { client, databaseId } = getCosmosConfig();
  const database = client.database(databaseId);
  const container = database.container('Items');

  console.log('=== Testing Query ===');
  
  // First, let's see all items for the project
  const allItemsQuery = {
    query: 'SELECT c.displayId, c.status.statusId, c.locked, c.nextReviewDate, c.deletedAt FROM c WHERE c.projectId = @projectId',
    parameters: [
      { name: '@projectId', value: 'bae71bc8-c786-4010-ba58-e36c3142ecad' }
    ]
  };

  console.log('\n--- All items in project ---');
  const { resources: allItems } = await container.items.query(allItemsQuery).fetchAll();
  console.table(allItems);

  // Now test each condition separately
  console.log('\n--- Testing individual conditions ---');
  
  // Test 1: Basic filters
  const basicQuery = {
    query: 'SELECT c.displayId, c.status.statusId, c.locked FROM c WHERE c.tenantId = @tenantId AND c.projectId = @projectId',
    parameters: [
      { name: '@tenantId', value: '5fb9220d-9b0f-4d32-a248-6492457c3890' },
      { name: '@projectId', value: 'bae71bc8-c786-4010-ba58-e36c3142ecad' }
    ]
  };
  const { resources: basicItems } = await container.items.query(basicQuery).fetchAll();
  console.log('Basic filters:', basicItems.length, 'items');

  // Test 2: Add locked = false
  const unlockedQuery = {
    query: 'SELECT c.displayId, c.status.statusId, c.locked FROM c WHERE c.tenantId = @tenantId AND c.projectId = @projectId AND c.locked = false',
    parameters: [
      { name: '@tenantId', value: '5fb9220d-9b0f-4d32-a248-6492457c3890' },
      { name: '@projectId', value: 'bae71bc8-c786-4010-ba58-e36c3142ecad' }
    ]
  };
  const { resources: unlockedItems } = await container.items.query(unlockedQuery).fetchAll();
  console.log('Unlocked items:', unlockedItems.length, 'items');
  console.table(unlockedItems);

  // Test 3: Add status filter
  const statusQuery = {
    query: 'SELECT c.displayId, c.status.statusId, c.locked FROM c WHERE c.tenantId = @tenantId AND c.projectId = @projectId AND c.locked = false AND ARRAY_CONTAINS(@statusIds, c.status.statusId)',
    parameters: [
      { name: '@tenantId', value: '5fb9220d-9b0f-4d32-a248-6492457c3890' },
      { name: '@projectId', value: 'bae71bc8-c786-4010-ba58-e36c3142ecad' },
      { name: '@statusIds', value: [1, 8, 6] }
    ]
  };
  const { resources: statusItems } = await container.items.query(statusQuery).fetchAll();
  console.log('Status filtered items:', statusItems.length, 'items');
  console.table(statusItems);

  // Test 4: Full query (with old IS_NULL conditions)
  const fullQuery = {
    query: `
      SELECT c.displayId, c.status.statusId, c.locked, c.nextReviewDate, c.deletedAt 
      FROM c 
      WHERE c.tenantId = @tenantId 
      AND c.projectId = @projectId
      AND c.locked = false
      AND ARRAY_CONTAINS(@statusIds, c.status.statusId)
      AND (IS_NULL(c.deletedAt))
      AND (IS_NULL(c.nextReviewDate) OR c.nextReviewDate <= @now)
    `,
    parameters: [
      { name: '@tenantId', value: '5fb9220d-9b0f-4d32-a248-6492457c3890' },
      { name: '@projectId', value: 'bae71bc8-c786-4010-ba58-e36c3142ecad' },
      { name: '@statusIds', value: [1, 8, 6] },
      { name: '@now', value: new Date().toISOString() }
    ]
  };
  const { resources: fullItems } = await container.items.query(fullQuery).fetchAll();
  console.log('Full query results (old IS_NULL):', fullItems.length, 'items');
  console.table(fullItems);

  // Test 5: Test deletedAt condition separately
  const deletedAtQuery = {
    query: 'SELECT c.displayId, c.status.statusId, c.locked, c.deletedAt FROM c WHERE c.tenantId = @tenantId AND c.projectId = @projectId AND c.locked = false AND ARRAY_CONTAINS(@statusIds, c.status.statusId) AND (NOT IS_DEFINED(c.deletedAt))',
    parameters: [
      { name: '@tenantId', value: '5fb9220d-9b0f-4d32-a248-6492457c3890' },
      { name: '@projectId', value: 'bae71bc8-c786-4010-ba58-e36c3142ecad' },
      { name: '@statusIds', value: [1, 8, 6] }
    ]
  };
  const { resources: deletedAtItems } = await container.items.query(deletedAtQuery).fetchAll();
  console.log('After deletedAt filter (NOT IS_DEFINED):', deletedAtItems.length, 'items');
  console.table(deletedAtItems);

  // Test 6: Test nextReviewDate condition separately
  const nextReviewQuery = {
    query: 'SELECT c.displayId, c.status.statusId, c.locked, c.nextReviewDate FROM c WHERE c.tenantId = @tenantId AND c.projectId = @projectId AND c.locked = false AND ARRAY_CONTAINS(@statusIds, c.status.statusId) AND (NOT IS_DEFINED(c.nextReviewDate) OR c.nextReviewDate <= @now)',
    parameters: [
      { name: '@tenantId', value: '5fb9220d-9b0f-4d32-a248-6492457c3890' },
      { name: '@projectId', value: 'bae71bc8-c786-4010-ba58-e36c3142ecad' },
      { name: '@statusIds', value: [1, 8, 6] },
      { name: '@now', value: new Date().toISOString() }
    ]
  };
  const { resources: nextReviewItems } = await container.items.query(nextReviewQuery).fetchAll();
  console.log('After nextReviewDate filter (NOT IS_DEFINED):', nextReviewItems.length, 'items');
  console.log('Current time:', new Date().toISOString());
  console.table(nextReviewItems);

  // Test 7: Test the corrected full query
  const correctedFullQuery = {
    query: `
      SELECT c.displayId, c.status.statusId, c.locked, c.nextReviewDate, c.deletedAt 
      FROM c 
      WHERE c.tenantId = @tenantId 
      AND c.projectId = @projectId
      AND c.locked = false
      AND ARRAY_CONTAINS(@statusIds, c.status.statusId)
      AND (NOT IS_DEFINED(c.deletedAt))
      AND (NOT IS_DEFINED(c.nextReviewDate) OR c.nextReviewDate <= @now)
    `,
    parameters: [
      { name: '@tenantId', value: '5fb9220d-9b0f-4d32-a248-6492457c3890' },
      { name: '@projectId', value: 'bae71bc8-c786-4010-ba58-e36c3142ecad' },
      { name: '@statusIds', value: [1, 8, 6] },
      { name: '@now', value: new Date().toISOString() }
    ]
  };
  const { resources: correctedFullItems } = await container.items.query(correctedFullQuery).fetchAll();
  console.log('Corrected full query results:', correctedFullItems.length, 'items');
  console.table(correctedFullItems);

  // Test 7: Check actual field values
  const fieldValuesQuery = {
    query: 'SELECT c.displayId, c.status.statusId, c.locked, c.nextReviewDate, c.deletedAt, IS_DEFINED(c.deletedAt) as deletedAtDefined, IS_NULL(c.deletedAt) as deletedAtIsNull, IS_DEFINED(c.nextReviewDate) as nextReviewDefined, IS_NULL(c.nextReviewDate) as nextReviewIsNull FROM c WHERE c.tenantId = @tenantId AND c.projectId = @projectId AND c.locked = false AND ARRAY_CONTAINS(@statusIds, c.status.statusId)',
    parameters: [
      { name: '@tenantId', value: '5fb9220d-9b0f-4d32-a248-6492457c3890' },
      { name: '@projectId', value: 'bae71bc8-c786-4010-ba58-e36c3142ecad' },
      { name: '@statusIds', value: [1, 8, 6] }
    ]
  };
  const { resources: fieldValues } = await container.items.query(fieldValuesQuery).fetchAll();
  console.log('\n--- Field value analysis ---');
  console.table(fieldValues);
}

debugQuery().catch(console.error);
