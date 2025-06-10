// Debug script to check actual tags in Cosmos DB items
import { getCosmosConfig } from './src/work-item/infrastructure/config/cosmos.config';

// Initialize Cosmos client using the configuration system
const { client, databaseId } = getCosmosConfig();
const database = client.database(databaseId);

async function checkTags() {
  try {
    console.log("🔍 Checking actual tags in Cosmos DB items...");
    console.log("Database ID:", databaseId);
    
    const itemsContainer = database.container('Items');
    console.log("Got container:", itemsContainer.id);
    
    // Query all items - get COMPLETE document structure to understand data
    console.log("Running query...");
    const { resources: items } = await itemsContainer.items.query({
      query: `
        SELECT *
        FROM c 
        WHERE c.documentType = 'Item'
      `
    }).fetchAll();
     console.log(`\n📊 Found ${items.length} items:`);
    
    if (items.length === 0) {
      console.log("No items found in database!");
      return;
    }

    // Log first few items to see COMPLETE structure
    console.log("\n🔍 COMPLETE ITEM STRUCTURES:");
    items.slice(0, 3).forEach((item, index) => {
      console.log(`\n📄 Item ${index + 1} - FULL DOCUMENT:`);
      console.log(JSON.stringify(item, null, 2));
      console.log("─".repeat(80));
    });
    
    // Group by project
    const projectGroups = items.reduce((groups, item) => {
      const projectId = item.projectId;
      if (!groups[projectId]) {
        groups[projectId] = [];
      }
      groups[projectId].push(item);
      return groups;
    }, {} as any);
  
  // Show items by project with their tags and ALL relevant fields
  Object.entries(projectGroups).forEach(([projectId, projectItems]) => {
    console.log(`\n📁 Project: ${projectId}`);
    (projectItems as any[]).forEach(item => {
      const tagValues = item.tags?.map((tag: any) => tag.value) || [];
      // Check both possible status structures
      const statusName = item.status?.statusName || item.statusName;
      const statusId = item.status?.statusId || item.statusId;
      const locked = item.locked || false;
      
      // Show ALL important fields for test writing
      console.log(`  📋 Item #${item.displayId}:`);
      console.log(`     🆔 ID: ${item.id}`);
      console.log(`     🏢 TenantId: ${item.tenantId}`);
      console.log(`     👤 ClientId: ${item.clientId || 'None'}`);
      console.log(`     📊 Status: ${statusName} (ID:${statusId})`);
      console.log(`     🔒 Locked: ${locked} ${item.lockedBy ? `by ${item.lockedBy}` : ''}`);
      console.log(`     📅 NextReview: ${item.nextReviewDate || 'None'}`);
      console.log(`     ⚡ Priority: ${item.priority}`);
      console.log(`     🏷️  Tags: [${tagValues.join(', ')}]`);
      console.log(`     📝 Data keys: [${Object.keys(item.data || {}).join(', ')}]`);
      
      // CORRECT eligibility check: QUEUED (1), DEFERRED (8), RETRYING (6) and not locked
      const isEligible = (statusId === 1 || statusId === 8 || statusId === 6) && !locked;
      const eligibleEmoji = isEligible ? '✅' : '❌';
      console.log(`     ${eligibleEmoji} ELIGIBLE: ${isEligible ? 'YES' : 'NO'}`);
      console.log(`     ` + "─".repeat(60));
    });
  });
  
  // Show unique tags across all items
  const allTags = new Set();
  items.forEach(item => {
    item.tags?.forEach((tag: any) => allTags.add(tag.value));
  });
  
  console.log(`\n🏷️  All unique tags found: [${Array.from(allTags).join(', ')}]`);
  
  // Show eligible items (QUEUED, DEFERRED, RETRYING) - use both statusName and statusId checks
  const eligibleItems = items.filter(item => {
    const statusName = item.status?.statusName || item.statusName;
    const statusId = item.status?.statusId || item.statusId;
    const locked = item.locked || false;
    
    // Check by both statusName and statusId to be sure
    const eligibleByName = statusName === 'QUEUED' || statusName === 'DEFERRED' || statusName === 'RETRYING';
    const eligibleById = statusId === 1 || statusId === 8 || statusId === 6;
    
    return (eligibleByName || eligibleById) && !locked;
  });
  
  console.log(`\n✅ Eligible items for getNextItem (${eligibleItems.length} total):`);
  if (eligibleItems.length === 0) {
    console.log("  🚫 NO ELIGIBLE ITEMS REMAINING - All items have been consumed!");
  } else {
    eligibleItems.forEach(item => {
      const tagValues = item.tags?.map((tag: any) => tag.value) || [];
      const statusName = item.status?.statusName || item.statusName;
      console.log(`  ✅ Project: ${item.projectId.substring(0, 8)}... Item #${item.displayId} (${statusName}) - Tags: [${tagValues.join(', ')}] - ClientId: ${item.clientId}`);
    });
  }

  // Summary by project
  console.log(`\n📊 SUMMARY BY PROJECT:`);
  Object.entries(projectGroups).forEach(([projectId, projectItems]) => {
    const eligibleCount = (projectItems as any[]).filter(item => {
      const statusName = item.status?.statusName || item.statusName;
      const statusId = item.status?.statusId || item.statusId;
      const locked = item.locked || false;
      const eligibleByName = statusName === 'QUEUED' || statusName === 'DEFERRED' || statusName === 'RETRYING';
      const eligibleById = statusId === 1 || statusId === 8 || statusId === 6;
      return (eligibleByName || eligibleById) && !locked;
    }).length;
    const totalCount = (projectItems as any[]).length;
    console.log(`  📁 ${projectId.substring(0, 8)}...: ${eligibleCount}/${totalCount} eligible items remaining`);
  });
  } catch (error) {
    console.error("Error in checkTags:", error);
    throw error;
  }
}

checkTags().then(() => {
  console.log("✅ Debug complete");
  process.exit(0);
}).catch((err) => {
  console.error("❌ Error:", err);
  process.exit(1);
});
