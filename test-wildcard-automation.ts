// Test script to specifically check wildcard automation matching
import { getCosmosConfig } from './src/work-item/infrastructure/config/cosmos.config';

// Initialize Cosmos client
const { client, databaseId } = getCosmosConfig();
const database = client.database(databaseId);

async function testAutomationWildcard(): Promise<void> {
  console.log("🔍 Testing automation wildcard patterns...");
  
  const itemsContainer = database.container('Items');
  
  // First, let's see what items are currently available
  console.log("\n📊 Current state of all items:");
  const { resources: allItems } = await itemsContainer.items.query({
    query: `
      SELECT c.displayId, c.projectId, c.status, c.locked, c.tags
      FROM c 
      WHERE c.documentType = 'Item'
    `
  }).fetchAll();
  
  // Group by project
  const projectGroups = allItems.reduce((groups, item) => {
    const projectId = item.projectId;
    if (!groups[projectId]) {
      groups[projectId] = [];
    }
    groups[projectId].push(item);
    return groups;
  }, {} as any);
  
  Object.entries(projectGroups).forEach(([projectId, projectItems]) => {
    console.log(`\n📁 Project: ${projectId.substring(0, 8)}...`);
    (projectItems as any[]).forEach(item => {
      const tagValues = item.tags?.map((tag: any) => tag.value) || [];
      const statusName = item.status?.statusName || 'Unknown';
      const statusId = item.status?.statusId || 'Unknown';
      const locked = item.locked || false;
      const isEligible = [1, 6, 8].includes(statusId) && !locked;
      const eligibleEmoji = isEligible ? '✅' : '❌';
      
      // Check if has automation-ready tag
      const hasAutomationReady = tagValues.some(tag => tag.includes('automation'));
      const automationEmoji = hasAutomationReady ? '🤖' : '  ';
      
      console.log(`  ${eligibleEmoji}${automationEmoji} Item #${item.displayId} (${statusName} ID:${statusId}) - Locked:${locked} - Tags: [${tagValues.join(', ')}]`);
    });
  });
  
  // Now test specific queries
  console.log("\n🧪 Testing specific wildcard queries...");
  
  // Test ends with 'ready'
  console.log("\n1. Testing '*ready' pattern:");
  const readyQuery = `
    SELECT c.displayId, c.projectId, c.status, c.locked, c.tags
    FROM c 
    WHERE c.documentType = 'Item'
      AND c.projectId = '9804e327-f3ac-43b5-aaa8-1d5209a083a2'
      AND c.status.statusId IN (1, 6, 8)
      AND c.locked = false
      AND EXISTS (
        SELECT VALUE t 
        FROM t IN c.tags 
        WHERE t.value LIKE '%ready'
      )
  `;
  
  const { resources: readyItems } = await itemsContainer.items.query({
    query: readyQuery
  }).fetchAll();
  
  console.log(`Found ${readyItems.length} items matching '*ready':`);
  readyItems.forEach(item => {
    const tagValues = item.tags?.map((tag: any) => tag.value) || [];
    console.log(`  ✅ Item #${item.displayId} - Tags: [${tagValues.join(', ')}]`);
  });
  
  // Test contains 'automation'
  console.log("\n2. Testing '*automation*' pattern:");
  const automationQuery = `
    SELECT c.displayId, c.projectId, c.status, c.locked, c.tags
    FROM c 
    WHERE c.documentType = 'Item'
      AND c.projectId = '9804e327-f3ac-43b5-aaa8-1d5209a083a2'
      AND c.status.statusId IN (1, 6, 8)
      AND c.locked = false
      AND EXISTS (
        SELECT VALUE t 
        FROM t IN c.tags 
        WHERE t.value LIKE '%automation%'
      )
  `;
  
  const { resources: automationItems } = await itemsContainer.items.query({
    query: automationQuery
  }).fetchAll();
  
  console.log(`Found ${automationItems.length} items matching '*automation*':`);
  automationItems.forEach(item => {
    const tagValues = item.tags?.map((tag: any) => tag.value) || [];
    console.log(`  ✅ Item #${item.displayId} - Tags: [${tagValues.join(', ')}]`);
  });
  
  // Check all projects for automation tags
  console.log("\n3. Checking all projects for automation tags:");
  const allAutomationQuery = `
    SELECT c.displayId, c.projectId, c.status, c.locked, c.tags
    FROM c 
    WHERE c.documentType = 'Item'
      AND c.status.statusId IN (1, 6, 8)
      AND c.locked = false
      AND EXISTS (
        SELECT VALUE t 
        FROM t IN c.tags 
        WHERE t.value LIKE '%automation%'
      )
  `;
  
  const { resources: allAutomationItems } = await itemsContainer.items.query({
    query: allAutomationQuery
  }).fetchAll();
  
  console.log(`Found ${allAutomationItems.length} eligible items with automation tags across all projects:`);
  allAutomationItems.forEach(item => {
    const tagValues = item.tags?.map((tag: any) => tag.value) || [];
    console.log(`  ✅ Project: ${item.projectId.substring(0, 8)}... Item #${item.displayId} - Tags: [${tagValues.join(', ')}]`);
  });
}

async function main(): Promise<void> {
  try {
    console.log("🚀 Starting automation wildcard test");
    console.log("Using Cosmos DB configuration: Local Emulator");
    console.log("🔧 Using local Cosmos DB emulator");
    
    await testAutomationWildcard();
    
    console.log("\n✅ Test complete");
  } catch (error) {
    console.error("❌ Error:", error);
    throw error;
  }
}

main().catch(console.error);
