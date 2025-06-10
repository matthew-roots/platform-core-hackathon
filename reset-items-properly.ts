// Reset all items to eligible states for testing
import { getCosmosConfig } from './src/work-item/infrastructure/config/cosmos.config';
import { getWorkItemStatusName } from './src/_shared/constants';

// Initialize Cosmos client using the configuration system
const { client, databaseId } = getCosmosConfig();
const database = client.database(databaseId);

async function resetItems() {
  console.log("Starting resetItems function...");
  try {
    console.log("🔄 Resetting all items to eligible states...");
    console.log("Database ID:", databaseId);
    
    const itemsContainer = database.container('Items');
    console.log("Got container:", itemsContainer.id);
    
    // Query all items
    console.log("Querying all items...");
    const { resources: items } = await itemsContainer.items.query({
      query: `
        SELECT c.id, c.tenantId, c.displayId, c.projectId, c.status, c.locked, c.lockedBy
        FROM c 
        WHERE c.documentType = 'Item'
      `
    }).fetchAll();
    
    console.log(`Found ${items.length} items to reset`);
    
    if (items.length === 0) {
      console.log("No items found in database!");
      return;
    }

    // Define the eligible statuses to rotate through
    const eligibleStatuses = [
      { id: 1, name: 'QUEUED' },
      { id: 6, name: 'RETRYING' }, 
      { id: 8, name: 'DEFERRED' }
    ];

    // Reset each item
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      
      // Rotate through eligible statuses based on index
      const statusIndex = i % eligibleStatuses.length;
      const targetStatus = eligibleStatuses[statusIndex];
      
      console.log(`Resetting item ${item.displayId} (${item.id.substring(0, 8)}...) to ${targetStatus.name}`);
      
      try {
        // Patch the item to reset it
        await itemsContainer
          .item(item.id, item.tenantId)
          .patch([
            { op: 'replace', path: '/locked', value: false },
            { op: 'replace', path: '/lockedBy', value: '' },
            { op: 'replace', path: '/status/statusId', value: targetStatus.id },
            { op: 'replace', path: '/status/statusName', value: targetStatus.name },
            { op: 'replace', path: '/updatedAt', value: new Date() }
          ]);
          
        console.log(`  ✅ Reset item ${item.displayId} to ${targetStatus.name} and unlocked`);
      } catch (error) {
        console.error(`  ❌ Failed to reset item ${item.displayId}:`, error);
      }
    }
    
    console.log("\n🎉 All items have been reset!");
    
    // Verify the reset by querying again
    console.log("\n🔍 Verifying reset...");
    const { resources: verifyItems } = await itemsContainer.items.query({
      query: `
        SELECT c.displayId, c.projectId, c.status, c.locked, c.tags, c.clientId
        FROM c 
        WHERE c.documentType = 'Item'
      `
    }).fetchAll();
    
    // Group by project for summary
    const projectGroups = verifyItems.reduce((groups, item) => {
      const projectId = item.projectId;
      if (!groups[projectId]) {
        groups[projectId] = [];
      }
      groups[projectId].push(item);
      return groups;
    }, {} as any);
    
    console.log(`\n📊 VERIFICATION SUMMARY:`);
    Object.entries(projectGroups).forEach(([projectId, projectItems]) => {
      console.log(`\n📁 Project: ${projectId.substring(0, 8)}...`);
      (projectItems as any[]).forEach(item => {
        const tagValues = item.tags?.map((tag: any) => tag.value) || [];
        const statusName = item.status?.statusName || 'Unknown';
        const statusId = item.status?.statusId || 'Unknown';
        const locked = item.locked || false;
        const isEligible = [1, 6, 8].includes(statusId) && !locked;
        const eligibleEmoji = isEligible ? '✅' : '❌';
        
        console.log(`  ${eligibleEmoji} Item #${item.displayId} (${statusName} ID:${statusId}) - Locked:${locked} - Tags: [${tagValues.join(', ')}] - ClientId: ${item.clientId || 'None'}`);
      });
    });
    
    // Count eligible items
    const eligibleCount = verifyItems.filter(item => {
      const statusId = item.status?.statusId || 0;
      const locked = item.locked || false;
      return [1, 6, 8].includes(statusId) && !locked;
    }).length;
    
    console.log(`\n🎯 RESULT: ${eligibleCount}/${verifyItems.length} items are now eligible for getNextItem`);
    
  } catch (error) {
    console.error("Error in resetItems:", error);
    throw error;
  }
}

resetItems().then(() => {
  console.log("✅ Reset complete");
  process.exit(0);
}).catch((err) => {
  console.error("❌ Error:", err);
  process.exit(1);
});
