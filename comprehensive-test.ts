// Comprehensive test script that first resets items, then tests getNextItem endpoint
import { exec } from 'child_process';
import { promisify } from 'util';
import { getCosmosConfig } from './src/work-item/infrastructure/config/cosmos.config';

const execAsync = promisify(exec);

// Initialize Cosmos client
const { client, databaseId } = getCosmosConfig();
const database = client.database(databaseId);

interface TestCase {
  name: string;
  description: string;
  projectId: string;
  tenantId: string;
  request: any;
  expectError?: boolean;
}

// ====== STEP 1: RESET ALL ITEMS ======
async function resetAllItems(): Promise<void> {
  console.log("🔄 STEP 1: Resetting all items to eligible states...");
  
  try {
    console.log("Running reset script...");
    const { stdout, stderr } = await execAsync('npx tsx reset-items-properly.ts');
    
    if (stderr) {
      console.log("Reset stderr:", stderr);
    }
    
    console.log("Reset output:", stdout);
    console.log("✅ Items reset completed");
    
    // Wait a moment for the changes to propagate
    await new Promise(resolve => setTimeout(resolve, 2000));
    
  } catch (error) {
    console.error("❌ Error running reset script:", error);
    throw error;
  }
}

// ====== STEP 2: ANALYZE CURRENT DATA ======
async function analyzeCurrentData(): Promise<{ projects: any[], tenantId: string, eligibleCount: number }> {
  console.log("🔍 STEP 2: Analyzing current data structure...");
  
  const itemsContainer = database.container('Items');
  
  // Query all items to understand structure
  const { resources: items } = await itemsContainer.items.query({
    query: `SELECT * FROM c WHERE c.documentType = 'Item'`
  }).fetchAll();
  
  if (items.length === 0) {
    throw new Error("No items found after reset!");
  }

  // Log first item to see complete structure
  console.log("\n📋 Sample item structure:", JSON.stringify(items[0], null, 2));
  
  // Extract tenant ID (should be same for all)
  const tenantId = items[0].tenantId;
  console.log(`\n🏢 Tenant ID: ${tenantId}`);
  
  // Group by project
  const projectGroups = items.reduce((groups, item) => {
    const projectId = item.projectId;
    if (!groups[projectId]) {
      groups[projectId] = [];
    }
    groups[projectId].push(item);
    return groups;
  }, {} as any);
  
  const projects = Object.entries(projectGroups);
  
  // Show eligible items by project
  console.log("\n📊 Items by project:");
  let eligibleCount = 0;
  
  projects.forEach(([projectId, projectItems]) => {
    console.log(`\n📁 Project: ${projectId.substring(0, 8)}...`);
    (projectItems as any[]).forEach(item => {
      const tagValues = item.tags?.map((tag: any) => tag.value) || [];
      const statusName = item.status?.statusName || 'Unknown';
      const statusId = item.status?.statusId || 0;
      const locked = item.locked || false;
      const isEligible = [1, 6, 8].includes(statusId) && !locked;
      
      if (isEligible) eligibleCount++;
      
      const eligibleEmoji = isEligible ? '✅' : '❌';
      console.log(`  ${eligibleEmoji} Item #${item.displayId} (${statusName} ID:${statusId}) - Locked:${locked} - Tags: [${tagValues.join(', ')}] - ClientId: ${item.clientId?.substring(0, 8)}...`);
    });
  });
  
  console.log(`\n🎯 Total eligible items: ${eligibleCount}/${items.length}`);
  
  return { projects, tenantId, eligibleCount };
}

// ====== STEP 3: RUN TESTS BY GROUPS ======
interface TestGroup {
  name: string;
  description: string;
  tests: TestCase[];
}

async function runTestsByGroups(projects: any[], tenantId: string): Promise<void> {
  console.log("\n🧪 STEP 3: Running getNextItem endpoint tests by groups...");
  
  // Get project IDs
  const projectIds = projects.map(([projectId, items]) => projectId);
  
  // Define test groups that will be run separately with resets between groups
  const testGroups: TestGroup[] = [
    {
      name: "BASIC FUNCTIONALITY",
      description: "Test basic endpoint functionality without complex filters",
      tests: [
        {
          name: "Basic - No Filters",
          description: "Get next item without any tag filters",
          projectId: projectIds[0],
          tenantId: tenantId,
          request: {}
        }
      ]
    },
    {
      name: "TAG INCLUSION",
      description: "Test tag inclusion filtering (items must have specified tags)",
      tests: [
        {
          name: "Include - Single Tag",
          description: "Get items that have 'urgent' tag",
          projectId: projectIds[0],
          tenantId: tenantId,
          request: {
            tagsInclude: ["urgent"]
          }
        },
        {
          name: "Include - Multiple Tags (AND)",
          description: "Get items that have BOTH 'urgent' AND 'review-needed' tags",
          projectId: projectIds[0],
          tenantId: tenantId,
          request: {
            tagsInclude: ["urgent", "review-needed"]
          }
        }
      ]
    },
    {
      name: "TAG EXCLUSION", 
      description: "Test tag exclusion filtering (items must NOT have specified tags)",
      tests: [
        {
          name: "Exclude - Single Tag",
          description: "Get items that do NOT have 'blocked' tag",
          projectId: projectIds[0],
          tenantId: tenantId,
          request: {
            tagsExclude: ["blocked"]
          }
        }
      ]
    },
    {
      name: "WILDCARD PATTERNS",
      description: "Test wildcard pattern matching in tag filters",
      tests: [
        {
          name: "Wildcard - Starts With",
          description: "Get items with tags starting with 'client' (client*)",
          projectId: projectIds[1] || projectIds[0],
          tenantId: tenantId,
          request: {
            tagsInclude: ["client*"]
          }
        },
        {
          name: "Wildcard - Ends With", 
          description: "Get items with tags ending with 'ready' (*ready)",
          projectId: projectIds[2], // Use project 9804e327 which has 'automation-ready' tags
          tenantId: tenantId,
          request: {
            tagsInclude: ["*ready"]
          }
        },
        {
          name: "Wildcard - Contains",
          description: "Get items with tags containing 'automation' (*automation*)",
          projectId: projectIds[0], // Use project 21ffc41a which has multiple automation-ready items
          tenantId: tenantId,
          request: {
            tagsInclude: ["*automation*"]
          }
        }
      ]
    },
    {
      name: "MIXED FILTERS",
      description: "Test combinations of inclusion and exclusion filters",
      tests: [
        {
          name: "Mixed - Include AND Exclude",
          description: "Get items with 'urgent' but WITHOUT 'blocked'",
          projectId: projectIds[0],
          tenantId: tenantId,
          request: {
            tagsInclude: ["urgent"],
            tagsExclude: ["blocked"]
          }
        }
      ]
    },
    {
      name: "EDGE CASES",
      description: "Test edge cases and error conditions",
      tests: [
        {
          name: "Edge - Impossible Filter",
          description: "Try to get items with non-existent tag",
          projectId: projectIds[0],
          tenantId: tenantId,
          request: {
            tagsInclude: ["non-existent-tag"]
          },
          expectError: true
        }
      ]
    }
  ];

  let totalSuccessCount = 0;
  let totalErrorCount = 0;
  let totalTestsRun = 0;

  // Run each test group separately with reset between groups
  for (let groupIndex = 0; groupIndex < testGroups.length; groupIndex++) {
    const group = testGroups[groupIndex];
    
    console.log(`\n${"="*80}`);
    console.log(`🎯 TEST GROUP ${groupIndex + 1}/${testGroups.length}: ${group.name}`);
    console.log(`📝 ${group.description}`);
    console.log(`🧪 Tests in group: ${group.tests.length}`);
    console.log(`${"="*80}`);
    
    // Reset items before each group (except the first one, already reset in main)
    if (groupIndex > 0) {
      console.log(`\n🔄 Resetting items before group ${groupIndex + 1}...`);
      await resetAllItems();
    }
    
    let groupSuccessCount = 0;
    let groupErrorCount = 0;

    for (const testCase of group.tests) {
      console.log(`\n🧪 Running Test: ${testCase.name}`);
      console.log(`📝 Description: ${testCase.description}`);
      
      const url = 'http://localhost:4000/items/next';
      const requestBody = {
        projectId: testCase.projectId,
        tenantId: testCase.tenantId,
        statusIds: [1, 6, 8], // QUEUED, RETRYING, DEFERRED
        ...testCase.request
      };
      
      console.log(`📤 Request:`, JSON.stringify(requestBody, null, 2));
      
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer test-user-123'
          },
          body: JSON.stringify(requestBody)
        });
        
        if (!response.ok) {
          if (testCase.expectError) {
            console.log(`✅ Expected error occurred: ${response.status} ${response.statusText}`);
            const errorText = await response.text();
            console.log(`   Error details: ${errorText}`);
            groupSuccessCount++;
            continue;
          } else {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
          }
        }
        
        if (testCase.expectError) {
          console.log(`❌ Expected error but got success`);
          groupErrorCount++;
          continue;
        }
        
        const result: any = await response.json();
        console.log(`✅ Success! Response:`, JSON.stringify(result, null, 2));
        
        // Show item summary
        if (result.item) {
          console.log(`📊 Retrieved item:`, {
            itemId: result.item.id?.substring(0, 8) + '...',
            displayId: result.item.displayId,
            statusId: result.item.statusId,
            statusName: result.item.statusName,
            locked: result.item.locked,
            clientId: result.item.clientId?.substring(0, 8) + '...',
            previousStatus: result.previousStatus
          });
        }
        
        groupSuccessCount++;
        
      } catch (error) {
        if (testCase.expectError) {
          console.log(`✅ Expected error occurred: ${error}`);
          groupSuccessCount++;
        } else {
          console.log(`❌ Test failed with error: ${error}`);
          groupErrorCount++;
        }
      }
      
      // Small delay between tests
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    totalSuccessCount += groupSuccessCount;
    totalErrorCount += groupErrorCount;
    totalTestsRun += group.tests.length;
    
    console.log(`\n📊 Group ${groupIndex + 1} Results: ${groupSuccessCount}/${group.tests.length} passed`);
  }
  
  console.log(`\n${"="*80}`);
  console.log(`📈 FINAL RESULTS: ${totalSuccessCount} passed, ${totalErrorCount} failed out of ${totalTestsRun} total tests`);
  console.log(`🎯 Success Rate: ${Math.round((totalSuccessCount / totalTestsRun) * 100)}%`);
  console.log(`${"="*80}`);
}

// ====== MAIN EXECUTION ======
async function main(): Promise<void> {
  console.log("🚀 Starting comprehensive getNextItem endpoint testing");
  console.log("=" .repeat(80));
  console.log("Script initialized successfully...");
  
  try {
    // Step 1: Reset all items
    await resetAllItems();
    
    // Step 2: Analyze current data
    const { projects, tenantId, eligibleCount } = await analyzeCurrentData();
    
    if (eligibleCount === 0) {
      throw new Error("No eligible items available for testing after reset!");
    }
    
    // Step 3: Run tests by groups with resets
    await runTestsByGroups(projects, tenantId);
    
    console.log("\n" + "=" .repeat(80));
    console.log("🏁 All testing completed!");
    
  } catch (error) {
    console.error("💥 Testing failed:", error);
    process.exit(1);
  }
}

// Run the comprehensive test
main().catch(error => {
  console.error("💥 Script failed:", error);
  process.exit(1);
});
