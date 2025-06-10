// Comprehensive test script for getNextItem endpoint
// This will test all tag filtering scenarios

interface TestCase {
  name: string;
  description: string;
  projectId: string;
  tenantId: string;
  request: any;
  expectedItems?: string[];  // Expected item display IDs or tag patterns
  expectError?: boolean;
}

// Test data from our debug output
const TEST_PROJECTS = {
  project1: "21ffc41a-7170-4e4a-9488-2fcfe9e13056", // Has items with: urgent, review-needed, automation-ready, blocked
  project2: "bae71bc8-c786-4010-ba58-e36c3142ecad", // Has items with: urgent, client-priority, escalated, review-needed, blocked, []
  project3: "9804e327-f3ac-43b5-aaa8-1d5209a083a2"  // Has items with: blocked, automation-ready, escalated, review-needed
};

const TENANT_ID = "11111111-1111-1111-1111-111111111111"; // From seed data

const testCases: TestCase[] = [
  // ====== BASIC FUNCTIONALITY TESTS ======
  {
    name: "Basic - No Filters",
    description: "Get next item without any tag filters",
    projectId: TEST_PROJECTS.project1,
    tenantId: TENANT_ID,
    request: {}
  },

  // ====== TAG INCLUSION TESTS ======
  {
    name: "Include - Single Tag",
    description: "Get items that have 'urgent' tag",
    projectId: TEST_PROJECTS.project1,
    tenantId: TENANT_ID,
    request: {
      tagsInclude: ["urgent"]
    }
  },
  
  {
    name: "Include - Multiple Tags (AND)",
    description: "Get items that have BOTH 'urgent' AND 'blocked' tags",
    projectId: TEST_PROJECTS.project1,
    tenantId: TENANT_ID,
    request: {
      tagsInclude: ["urgent", "blocked"]
    }
  },

  // ====== TAG EXCLUSION TESTS ======
  {
    name: "Exclude - Single Tag",
    description: "Get items that do NOT have 'blocked' tag",
    projectId: TEST_PROJECTS.project1,
    tenantId: TENANT_ID,
    request: {
      tagsExclude: ["blocked"]
    }
  },

  {
    name: "Exclude - Multiple Tags (OR)",
    description: "Get items that have NEITHER 'blocked' NOR 'urgent' tags",
    projectId: TEST_PROJECTS.project1,
    tenantId: TENANT_ID,
    request: {
      tagsExclude: ["blocked", "urgent"]
    }
  },

  // ====== MIXED INCLUDE/EXCLUDE TESTS ======
  {
    name: "Mixed - Include AND Exclude",
    description: "Get items with 'review-needed' but WITHOUT 'blocked'",
    projectId: TEST_PROJECTS.project1,
    tenantId: TENANT_ID,
    request: {
      tagsInclude: ["review-needed"],
      tagsExclude: ["blocked"]
    }
  },

  // ====== WILDCARD PATTERN TESTS ======
  {
    name: "Wildcard - Starts With",
    description: "Get items with tags starting with 'client' (client*)",
    projectId: TEST_PROJECTS.project2,
    tenantId: TENANT_ID,
    request: {
      tagsInclude: ["client*"]
    }
  },

  {
    name: "Wildcard - Ends With", 
    description: "Get items with tags ending with 'ready' (*ready)",
    projectId: TEST_PROJECTS.project1,
    tenantId: TENANT_ID,
    request: {
      tagsInclude: ["*ready"]
    }
  },

  {
    name: "Wildcard - Contains",
    description: "Get items with tags containing 'automation' (*automation*)",
    projectId: TEST_PROJECTS.project1,
    tenantId: TENANT_ID,
    request: {
      tagsInclude: ["*automation*"]
    }
  },

  // ====== CLIENT ID FILTERING TESTS ======
  {
    name: "ClientId Filter",
    description: "Get items for specific client ID",
    projectId: TEST_PROJECTS.project2,
    tenantId: TENANT_ID,
    request: {
      clientId: "a1047dbb-655f-40d9-b7b7-de649e39ab2b" // Item with no tags
    }
  },

  {
    name: "ClientId + Tags",
    description: "Get items for specific client with 'urgent' tag",
    projectId: TEST_PROJECTS.project1,
    tenantId: TENANT_ID,
    request: {
      clientId: "91ffb84d-a2ed-4fb9-96ed-006cf296fdd7", // Item #1 with urgent tag
      tagsInclude: ["urgent"]
    }
  },

  // ====== EDGE CASES ======
  {
    name: "Edge - No Tag Items",
    description: "Get items that have no tags (empty tag array)",
    projectId: TEST_PROJECTS.project2,
    tenantId: TENANT_ID,
    request: {
      clientId: "a1047dbb-655f-40d9-b7b7-de649e39ab2b" // This item has no tags
    }
  },

  {
    name: "Edge - Impossible Filter",
    description: "Try to get items with non-existent tag",
    projectId: TEST_PROJECTS.project1,
    tenantId: TENANT_ID,
    request: {
      tagsInclude: ["non-existent-tag"]
    },
    expectError: true
  }
];

async function runTest(testCase: TestCase): Promise<void> {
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
        return;
      } else {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
    }
    
    if (testCase.expectError) {
      console.log(`❌ Expected error but got success`);
      return;
    }
    
    const result: any = await response.json();
    console.log(`✅ Success! Full response:`, JSON.stringify(result, null, 2));
    console.log(`📊 Item summary:`, {
      itemId: result.item?.id?.substring(0, 8) + '...',
      displayId: result.item?.displayId,
      statusId: result.item?.statusId,
      statusName: result.item?.statusName,
      locked: result.item?.locked,
      clientId: result.item?.clientId?.substring(0, 8) + '...',
      previousStatus: result.previousStatus
    });
    
    // Additional validation could be added here to check if the returned item
    // actually matches the expected filters
    
  } catch (error) {
    if (testCase.expectError) {
      console.log(`✅ Expected error occurred: ${error}`);
    } else {
      console.log(`❌ Test failed with error: ${error}`);
    }
  }
}

async function runAllTests(): Promise<void> {
  console.log("🚀 Starting comprehensive getNextItem endpoint tests");
  console.log("=" .repeat(80));
  
  // Test if the server is running first
  try {
    console.log("🔗 Testing server connectivity...");
    const healthCheck = await fetch('http://localhost:4000/items/next', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer test-user-123'
      },
      body: JSON.stringify({
        projectId: TEST_PROJECTS.project1,
        tenantId: TENANT_ID,
        statusIds: [1, 6, 8]
      })
    });
    console.log(`📡 Server responded with status: ${healthCheck.status}`);
  } catch (error) {
    console.error(`❌ Cannot reach server: ${error}`);
    return;
  }
  
  for (const testCase of testCases) {
    await runTest(testCase);
    
    // Small delay between tests to see results clearly
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  
  console.log("\n" + "=" .repeat(80));
  console.log("🏁 All tests completed!");
}

// Run the tests
console.log("📋 Script starting...");
runAllTests().catch(error => {
  console.error("💥 Script failed:", error);
  process.exit(1);
});
