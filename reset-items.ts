// Reset script to unlock all items and set them back to eligible statuses
import { getCosmosConfig } from './src/work-item/infrastructure/config/cosmos.config';

const { client, databaseId } = getCosmosConfig();
const database = client.database(databaseId);

async function resetItems() {
  try {
    console.log("🔄 Resetting all items to unlocked and eligible statuses...");
    
    const itemsContainer = database.container('Items');
    
    // Get all items
    const { resources: items } = await itemsContainer.items.query({
      query: `SELECT * FROM c WHERE c.documentType = 'Item'`
    }).fetchAll();
    
    console.log(`Found ${items.length} items to reset`);
    
    // Define eligible statuses to rotate through
    const eligibleStatuses = [
      { statusId: 1, statusName: "QUEUED" },      // Most common
      { statusId: 6, statusName: "RETRYING" },    // Some retrying  
      { statusId: 8, statusName: "DEFERRED" }     // Some deferred
    ];
    
    let resetCount = 0;
    
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      
      // Assign status in rotation: mostly QUEUED, some RETRYING, some DEFERRED
      let newStatus;
      if (i % 5 === 0) {
        newStatus = eligibleStatuses[2]; // DEFERRED  
      } else if (i % 3 === 0) {
        newStatus = eligibleStatuses[1]; // RETRYING
      } else {
        newStatus = eligibleStatuses[0]; // QUEUED
      }
      
      console.log(`Resetting Item #${item.displayId}: ${item.status?.statusName} → ${newStatus.statusName}, locked:${item.locked} → false`);
      
      // Update the item
      await itemsContainer
        .item(item.id, item.tenantId)
        .patch([
          { op: 'replace', path: '/status', value: newStatus },
          { op: 'replace', path: '/locked', value: false },
          { op: 'replace', path: '/lockedBy', value: '' },
          { op: 'replace', path: '/updatedAt', value: new Date().toISOString() }
        ]);
      
      resetCount++;
    }
    
    console.log(`✅ Successfully reset ${resetCount} items`);
    
    // Verify the reset
    console.log("\n🔍 Verifying reset...");
    const { resources: verifyItems } = await itemsContainer.items.query({
      query: `SELECT c.displayId, c.status, c.locked FROM c WHERE c.documentType = 'Item' ORDER BY c.displayId ASC`
    }).fetchAll();
    
    const eligibleCount = verifyItems.filter(item => 
      [1, 6, 8].includes(item.status.statusId) && !item.locked
    ).length;
    
    console.log(`\n📊 Reset Results:`);
    verifyItems.forEach(item => {
      const eligible = [1, 6, 8].includes(item.status.statusId) && !item.locked;
      console.log(`  ${eligible ? '✅' : '❌'} Item #${item.displayId}: ${item.status.statusName} (ID:${item.status.statusId}), locked: ${item.locked}`);
    });
    
    console.log(`\n✅ Total eligible items after reset: ${eligibleCount}/${verifyItems.length}`);
    
  } catch (error) {
    console.error("❌ Error resetting items:", error);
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
