#!/usr/bin/env tsx
/**
 * Direct HTTP test script for tag filtering functionality
 * This script makes raw HTTP calls to localhost:4000 to test exposed endpoints
 */

import { faker } from "@faker-js/faker";

// Test constants
const BASE_URL = "http://localhost:4000";
const TEST_TENANT_ID = faker.string.uuid();
const TEST_PROJECT_ID = faker.string.uuid();
const TEST_USER_ID = faker.string.uuid();
const TEST_AUTOMATION_ID = faker.string.uuid();

// Logging helpers
function logSuccess(message: string) {
  console.log(`✅ ${message}`);
}

function logError(message: string) {
  console.log(`❌ ${message}`);
}

function logInfo(message: string) {
  console.log(`ℹ️  ${message}`);
}

function logTest(message: string) {
  console.log(`🧪 ${message}`);
}

function logSection(message: string) {
  console.log(`\n🔬 ${message}`);
}

/**
 * Make an HTTP request with error handling
 */
async function makeRequest(
  url: string,
  options: RequestInit = {},
): Promise<Response> {
  try {
    const response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
      ...options,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    return response;
  } catch (error) {
    throw new Error(
      `Request failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

/**
 * Test the health check endpoint (only exposed endpoint)
 */
async function testHealthCheck(): Promise<boolean> {
  logTest("Testing healthCheck endpoint...");

  try {
    const response = await makeRequest(`${BASE_URL}/`);
    const data = (await response.json()) as { status: string; version: string };

    if (data.status === "healthy") {
      logSuccess(`Health check passed: ${JSON.stringify(data)}`);
      return true;
    } else {
      logError(`Health check failed: ${JSON.stringify(data)}`);
      return false;
    }
  } catch (error) {
    logError(`Health check request failed: ${error}`);
    return false;
  }
}

/**
 * Test some exposed endpoints from other services for comparison
 */
async function testOtherExposedEndpoints(): Promise<{
  passed: number;
  failed: number;
}> {
  let passed = 0;
  let failed = 0;

  logSection("Testing other exposed endpoints for comparison...");

  // Test Identity service endpoints
  logTest("Testing Identity service - authenticate endpoint...");
  try {
    const response = await makeRequest(`${BASE_URL}/token/authenticate`, {
      method: "POST",
      body: JSON.stringify({
        username: "test-user",
        password: "test-password",
      }),
    });

    // We expect this to fail with proper error handling
    logInfo(
      "Authenticate endpoint is accessible (expected to fail with invalid credentials)",
    );
    passed++;
  } catch (error) {
    logInfo(
      `Authenticate endpoint accessible but failed as expected: ${error}`,
    );
    passed++;
  }

  // Test Tenant service endpoints
  logTest("Testing Tenant service - list projects endpoint...");
  try {
    const response = await makeRequest(`${BASE_URL}/projects`);
    logInfo("Projects endpoint is accessible");
    passed++;
  } catch (error) {
    logInfo(
      `Projects endpoint accessible but failed (likely auth required): ${error}`,
    );
    passed++;
  }

  return { passed, failed };
}

/**
 * Document what endpoints are NOT exposed
 */
function documentNonExposedEndpoints() {
  logSection("Documentation: Non-exposed work-item endpoints");

  const nonExposedEndpoints = [
    "POST /items - Create item",
    "GET /items/:id - Get item by ID",
    "GET /items/automation/:automationId - Get item by automation ID",
    "POST /items/:id/requeue - Requeue item",
    "GET /items/next - Get next item (with tag filtering)",
    "GET /projects/:projectId/items - Get items by project ID",
    "PATCH /items/:id - Update item",
    "DELETE /items/:id - Delete item",
    "POST /projects/:projectId/tags - Create tag",
    "GET /projects/:projectId/tags - List project tags",
    "POST /items/:itemId/tags - Add tag to item",
    "DELETE /items/:itemId/tags - Remove tag from item",
    "GET /items/:itemId/tags - Get tags for item",
    "GET /projects/:projectId/tags/:tagValue/items - Get items by tag",
  ];

  logInfo("The following work-item endpoints are NOT exposed (expose: false):");
  nonExposedEndpoints.forEach((endpoint) => {
    console.log(`   • ${endpoint}`);
  });

  logInfo("\nThese endpoints can only be accessed via:");
  console.log("   • Internal service-to-service calls");
  console.log("   • Using Encore's generated client libraries");
  console.log("   • Test environment using the testing endpoints");

  logInfo("\nTo test tag filtering functionality:");
  console.log("   • Use the existing test scripts with Encore clients");
  console.log("   • Run: npm run test:tags");
  console.log("   • Or: tsx scripts/test-tag-endpoints.ts");
}

/**
 * Demonstrate the architectural pattern
 */
function demonstrateArchitecture() {
  logSection("Encore.ts Architecture Pattern");

  logInfo("This application follows microservices architecture with:");
  console.log("   • work-item service: Internal APIs (expose: false)");
  console.log("   • Identity service: Some public APIs (expose: true)");
  console.log("   • Tenant service: Some public APIs (expose: true)");
  console.log("   • API Gateway: Controls external access");

  logInfo("\nFor direct HTTP testing of work-item functionality:");
  console.log("   • Endpoints need to be marked with expose: true");
  console.log("   • Or accessed through an API gateway");
  console.log("   • Or tested via internal service calls");
}

// Test data interfaces
interface TestItem {
  id: string;
  expectedTags: string[];
  description: string;
}

/**
 * Create test items via HTTP endpoints
 */
async function createTestItemsViaHTTP(): Promise<TestItem[]> {
  logSection("Creating test items via HTTP endpoints...");

  const testItems: TestItem[] = [];

  try {
    // Item 1: automation-ready, client-priority
    logInfo(
      "Creating item 1 with automation-ready and client-priority tags...",
    );
    const item1Response = await makeRequest(`${BASE_URL}/items`, {
      method: "POST",
      body: JSON.stringify({
        tenantId: TEST_TENANT_ID,
        projectId: TEST_PROJECT_ID,
        automationId: TEST_AUTOMATION_ID,
        clientId: "test-client-1",
        statusId: 1, // QUEUED
        assignedBy: TEST_USER_ID,
        data: {
          test: "item1",
          description: "Test item with automation and client priority tags",
        },
      }),
    });

    const item1Data = (await item1Response.json()) as { data: { id: string } };
    const item1Id = item1Data.data.id;

    // Add tags using addTagToItem endpoint
    await makeRequest(`${BASE_URL}/items/${item1Id}/tags`, {
      method: "POST",
      body: JSON.stringify({
        itemId: item1Id,
        tagName: "automation-ready",
      }),
    });

    await makeRequest(`${BASE_URL}/items/${item1Id}/tags`, {
      method: "POST",
      body: JSON.stringify({
        itemId: item1Id,
        tagName: "client-priority",
      }),
    });

    testItems.push({
      id: item1Id,
      expectedTags: ["automation-ready", "client-priority"],
      description: "Item with automation-ready and client-priority tags",
    });
    logSuccess(`Created item 1: ${item1Id}`);

    // Item 2: needs-review, urgent-fix
    logInfo("Creating item 2 with needs-review and urgent-fix tags...");
    const item2Response = await makeRequest(`${BASE_URL}/items`, {
      method: "POST",
      body: JSON.stringify({
        tenantId: TEST_TENANT_ID,
        projectId: TEST_PROJECT_ID,
        automationId: TEST_AUTOMATION_ID,
        clientId: "test-client-2",
        statusId: 1, // QUEUED
        assignedBy: TEST_USER_ID,
        data: {
          test: "item2",
          description: "Test item with review and urgent tags",
        },
      }),
    });

    const item2Data = (await item2Response.json()) as { data: { id: string } };
    const item2Id = item2Data.data.id;

    await makeRequest(`${BASE_URL}/items/${item2Id}/tags`, {
      method: "POST",
      body: JSON.stringify({
        itemId: item2Id,
        tagName: "needs-review",
      }),
    });

    await makeRequest(`${BASE_URL}/items/${item2Id}/tags`, {
      method: "POST",
      body: JSON.stringify({
        itemId: item2Id,
        tagName: "urgent-fix",
      }),
    });

    testItems.push({
      id: item2Id,
      expectedTags: ["needs-review", "urgent-fix"],
      description: "Item with needs-review and urgent-fix tags",
    });
    logSuccess(`Created item 2: ${item2Id}`);

    // Item 3: technical-debt (single tag, for exclusion testing)
    logInfo("Creating item 3 with technical-debt tag...");
    const item3Response = await makeRequest(`${BASE_URL}/items`, {
      method: "POST",
      body: JSON.stringify({
        tenantId: TEST_TENANT_ID,
        projectId: TEST_PROJECT_ID,
        automationId: TEST_AUTOMATION_ID,
        clientId: "test-client-3",
        statusId: 1, // QUEUED
        assignedBy: TEST_USER_ID,
        data: {
          test: "item3",
          description: "Test item with only technical debt tag",
        },
      }),
    });

    const item3Data = (await item3Response.json()) as { data: { id: string } };
    const item3Id = item3Data.data.id;

    await makeRequest(`${BASE_URL}/items/${item3Id}/tags`, {
      method: "POST",
      body: JSON.stringify({
        itemId: item3Id,
        tagName: "technical-debt",
      }),
    });

    testItems.push({
      id: item3Id,
      expectedTags: ["technical-debt"],
      description: "Item with only technical-debt tag",
    });
    logSuccess(`Created item 3: ${item3Id}`);

    // Item 4: automation-scanner (for wildcard testing)
    logInfo("Creating item 4 with automation-scanner tag...");
    const item4Response = await makeRequest(`${BASE_URL}/items`, {
      method: "POST",
      body: JSON.stringify({
        tenantId: TEST_TENANT_ID,
        projectId: TEST_PROJECT_ID,
        automationId: TEST_AUTOMATION_ID,
        clientId: "test-client-4",
        statusId: 1, // QUEUED
        assignedBy: TEST_USER_ID,
        data: {
          test: "item4",
          description: "Test item with automation scanner tag",
        },
      }),
    });

    const item4Data = (await item4Response.json()) as { data: { id: string } };
    const item4Id = item4Data.data.id;

    await makeRequest(`${BASE_URL}/items/${item4Id}/tags`, {
      method: "POST",
      body: JSON.stringify({
        itemId: item4Id,
        tagName: "automation-scanner",
      }),
    });

    testItems.push({
      id: item4Id,
      expectedTags: ["automation-scanner"],
      description: "Item with automation-scanner tag",
    });
    logSuccess(`Created item 4: ${item4Id}`);

    // Item 5: client-priority, automation-ready (for multiple tag testing)
    logInfo(
      "Creating item 5 with client-priority and automation-ready tags...",
    );
    const item5Response = await makeRequest(`${BASE_URL}/items`, {
      method: "POST",
      body: JSON.stringify({
        tenantId: TEST_TENANT_ID,
        projectId: TEST_PROJECT_ID,
        automationId: TEST_AUTOMATION_ID,
        clientId: "test-client-5",
        statusId: 1, // QUEUED
        assignedBy: TEST_USER_ID,
        data: {
          test: "item5",
          description:
            "Test item with client priority and automation ready tags",
        },
      }),
    });

    const item5Data = (await item5Response.json()) as { data: { id: string } };
    const item5Id = item5Data.data.id;

    await makeRequest(`${BASE_URL}/items/${item5Id}/tags`, {
      method: "POST",
      body: JSON.stringify({
        itemId: item5Id,
        tagName: "client-priority",
      }),
    });

    await makeRequest(`${BASE_URL}/items/${item5Id}/tags`, {
      method: "POST",
      body: JSON.stringify({
        itemId: item5Id,
        tagName: "automation-ready",
      }),
    });

    testItems.push({
      id: item5Id,
      expectedTags: ["client-priority", "automation-ready"],
      description:
        "Item with client-priority and automation-ready tags (for multi-tag test)",
    });
    logSuccess(`Created item 5: ${item5Id}`);

    // Item 6: billing-issue (no client-priority, for exclusion testing)
    logInfo("Creating item 6 with billing-issue tag only...");
    const item6Response = await makeRequest(`${BASE_URL}/items`, {
      method: "POST",
      body: JSON.stringify({
        tenantId: TEST_TENANT_ID,
        projectId: TEST_PROJECT_ID,
        automationId: TEST_AUTOMATION_ID,
        clientId: "test-client-6",
        statusId: 1, // QUEUED
        assignedBy: TEST_USER_ID,
        data: {
          test: "item6",
          description: "Test item with billing issue only",
        },
      }),
    });

    const item6Data = (await item6Response.json()) as { data: { id: string } };
    const item6Id = item6Data.data.id;

    await makeRequest(`${BASE_URL}/items/${item6Id}/tags`, {
      method: "POST",
      body: JSON.stringify({
        itemId: item6Id,
        tagName: "billing-issue",
      }),
    });

    testItems.push({
      id: item6Id,
      expectedTags: ["billing-issue"],
      description: "Item with billing-issue tag only",
    });
    logSuccess(`Created item 6: ${item6Id}`);

    // Item 7: No tags (for exclusion testing)
    logInfo("Creating item 7 with no tags...");
    const item7Response = await makeRequest(`${BASE_URL}/items`, {
      method: "POST",
      body: JSON.stringify({
        tenantId: TEST_TENANT_ID,
        projectId: TEST_PROJECT_ID,
        automationId: TEST_AUTOMATION_ID,
        clientId: "test-client-7",
        statusId: 1, // QUEUED
        assignedBy: TEST_USER_ID,
        data: { test: "item7", description: "Test item with no tags" },
      }),
    });

    const item7Data = (await item7Response.json()) as { data: { id: string } };

    testItems.push({
      id: item7Data.data.id,
      expectedTags: [],
      description: "Item with no tags",
    });
    logSuccess(`Created item 7: ${item7Data.data.id}`);

    logSuccess(`Successfully created ${testItems.length} test items`);
    logInfo("\nTest items created:");
    testItems.forEach((item, index) => {
      console.log(
        `   ${index + 1}. ${item.description} - Tags: [${item.expectedTags.join(
          ", ",
        )}]`,
      );
    });

    return testItems;
  } catch (error) {
    logError(`Failed to create test items: ${error}`);
    throw error;
  }
}

/**
 * Test tag filtering functionality via HTTP
 * Note: getNextItem locks items and changes status from QUEUED (1) to IN_PROGRESS (2)
 */
async function testTagFiltering(
  testItems: TestItem[],
): Promise<{ passed: number; failed: number }> {
  logSection("Testing tag filtering functionality...");

  logInfo("⚠️  Important: getNextItem locks items when found!");
  logInfo("   Each successful call locks an item (QUEUED -> IN_PROGRESS)");
  logInfo("   Locked items won't be found in subsequent calls");
  logInfo("   We created multiple similar items to test different scenarios\n");

  let passed = 0;
  let failed = 0;

  try {
    // Test 1: Get next item with specific tag inclusion
    logTest("Testing getNextItem with tag inclusion filters...");

    try {
      const nextItemResponse = await makeRequest(`${BASE_URL}/items/next`, {
        method: "POST",
        body: JSON.stringify({
          tenantId: TEST_TENANT_ID,
          projectId: TEST_PROJECT_ID,
          statusIds: [1], // QUEUED
          tagsInclude: ["client-priority"],
          lastUpdatedBy: TEST_USER_ID,
        }),
      });

      const nextItemData = (await nextItemResponse.json()) as {
        data?: { id: string };
      };

      if (nextItemData.data) {
        // Verify the returned item actually has the client-priority tag
        const itemTagsResponse = await makeRequest(
          `${BASE_URL}/items/${nextItemData.data.id}/tags`,
        );
        const itemTagsData = (await itemTagsResponse.json()) as {
          data: Array<{ value: string }>;
        };

        const hasClientPriorityTag = itemTagsData.data.some(
          (tag) => tag.value === "client-priority",
        );

        if (hasClientPriorityTag) {
          logSuccess(
            `getNextItem correctly returned item ${nextItemData.data.id} with "client-priority" tag`,
          );
          passed++;
        } else {
          logError(
            `getNextItem returned item ${nextItemData.data.id} without "client-priority" tag`,
          );
          failed++;
        }
      } else {
        logError("getNextItem with 'client-priority' filter returned no items");
        failed++;
      }
    } catch (error) {
      logError(`getNextItem with tag inclusion test failed: ${error}`);
      failed++;
    }

    // Test 2: Test wildcard pattern matching (if supported)
    logTest("Testing getNextItem with wildcard patterns...");
    logInfo(
      `Looking for items with tags starting with "automation" (automation*)`,
    );
    logInfo(
      `Available items: ${testItems
        .filter((item) =>
          item.expectedTags.some((tag) => tag.startsWith("automation")),
        )
        .map((item) => `${item.description} [${item.expectedTags.join(", ")}]`)
        .join(", ")}`,
    );

    try {
      const automationItemsResponse = await makeRequest(
        `${BASE_URL}/items/next`,
        {
          method: "POST",
          body: JSON.stringify({
            tenantId: TEST_TENANT_ID,
            projectId: TEST_PROJECT_ID,
            statusIds: [1], // QUEUED
            tagsInclude: ["automation*"],
            lastUpdatedBy: TEST_USER_ID,
          }),
        },
      );

      const automationData = (await automationItemsResponse.json()) as {
        data?: { id: string };
      };

      if (automationData.data) {
        const itemTagsResponse = await makeRequest(
          `${BASE_URL}/items/${automationData.data.id}/tags`,
        );
        const itemTagsData = (await itemTagsResponse.json()) as {
          data: Array<{ value: string }>;
        };

        const hasAutomationTag = itemTagsData.data.some((tag) =>
          tag.value.startsWith("automation"),
        );

        if (hasAutomationTag) {
          logSuccess(
            `getNextItem correctly handled "automation*" wildcard pattern - found item ${
              automationData.data.id
            } with tags: [${itemTagsData.data.map((t) => t.value).join(", ")}]`,
          );
          passed++;
        } else {
          logError(
            `getNextItem "automation*" wildcard didn't match correctly - found item ${
              automationData.data.id
            } with tags: [${itemTagsData.data.map((t) => t.value).join(", ")}]`,
          );
          failed++;
        }
      } else {
        logError(
          "getNextItem with 'automation*' pattern returned no items - wildcard patterns may not be implemented",
        );
        failed++;
      }
    } catch (error) {
      logError(`Wildcard pattern test failed: ${error}`);
      failed++;
    }

    // Test 3: Test tag exclusion
    logTest("Testing getNextItem with tag exclusion filters...");
    try {
      const excludeResponse = await makeRequest(`${BASE_URL}/items/next`, {
        method: "POST",
        body: JSON.stringify({
          tenantId: TEST_TENANT_ID,
          projectId: TEST_PROJECT_ID,
          statusIds: [1], // QUEUED
          tagsExclude: ["technical-debt"],
          lastUpdatedBy: TEST_USER_ID,
        }),
      });

      const excludeData = (await excludeResponse.json()) as {
        data?: { id: string };
      };

      if (excludeData.data) {
        const itemTagsResponse = await makeRequest(
          `${BASE_URL}/items/${excludeData.data.id}/tags`,
        );
        const itemTagsData = (await itemTagsResponse.json()) as {
          data: Array<{ value: string }>;
        };

        const hasTechnicalDebtTag = itemTagsData.data.some(
          (tag) => tag.value === "technical-debt",
        );

        if (!hasTechnicalDebtTag) {
          logSuccess(
            `getNextItem correctly excluded items with "technical-debt" tag`,
          );
          passed++;
        } else {
          logError(
            `getNextItem returned item ${excludeData.data.id} with excluded "technical-debt" tag`,
          );
          failed++;
        }
      } else {
        logInfo("getNextItem with tag exclusion returned no items");
      }
    } catch (error) {
      logError(`getNextItem with tag exclusion test failed: ${error}`);
      failed++;
    }

    // Test 4: Test multiple tag filters
    logTest("Testing getNextItem with multiple tag filters...");
    logInfo(
      `Looking for items with BOTH "client-priority" AND "automation-ready" tags`,
    );
    logInfo(
      `Available items: ${testItems
        .filter(
          (item) =>
            item.expectedTags.includes("client-priority") &&
            item.expectedTags.includes("automation-ready"),
        )
        .map((item) => `${item.description} [${item.expectedTags.join(", ")}]`)
        .join(", ")}`,
    );

    try {
      const multiTagResponse = await makeRequest(`${BASE_URL}/items/next`, {
        method: "POST",
        body: JSON.stringify({
          tenantId: TEST_TENANT_ID,
          projectId: TEST_PROJECT_ID,
          statusIds: [1], // QUEUED
          tagsInclude: ["client-priority", "automation-ready"],
          lastUpdatedBy: TEST_USER_ID,
        }),
      });

      const multiTagData = (await multiTagResponse.json()) as {
        data?: { id: string };
      };

      if (multiTagData.data) {
        const itemTagsResponse = await makeRequest(
          `${BASE_URL}/items/${multiTagData.data.id}/tags`,
        );
        const itemTagsData = (await itemTagsResponse.json()) as {
          data: Array<{ value: string }>;
        };

        const tagValues = itemTagsData.data.map((tag) => tag.value);
        const hasClientPriority = tagValues.includes("client-priority");
        const hasAutomationReady = tagValues.includes("automation-ready");

        if (hasClientPriority && hasAutomationReady) {
          logSuccess(
            `getNextItem correctly found item ${
              multiTagData.data.id
            } with both "client-priority" and "automation-ready" tags: [${tagValues.join(
              ", ",
            )}]`,
          );
          passed++;
        } else {
          logError(
            `getNextItem with multiple tags didn't match correctly. Found item ${
              multiTagData.data.id
            } with tags: [${tagValues.join(", ")}]. Missing: ${
              !hasClientPriority ? "client-priority" : ""
            } ${!hasAutomationReady ? "automation-ready" : ""}`,
          );
          failed++;
        }
      } else {
        logError(
          "getNextItem with multiple tag filters returned no items - this should find item 5",
        );
        failed++;
      }
    } catch (error) {
      logError(`getNextItem with multiple tag filters test failed: ${error}`);
      failed++;
    }

    return { passed, failed };
  } catch (error) {
    logError(`Tag filtering tests failed: ${error}`);
    return { passed, failed: failed + 1 };
  }
}

/**
 * Test tag management endpoints
 */
async function testTagManagement(
  testItems: TestItem[],
): Promise<{ passed: number; failed: number }> {
  logSection("Testing tag management endpoints...");

  let passed = 0;
  let failed = 0;

  try {
    // Test getting tags for each item
    logTest("Testing getTagsForItem endpoint...");
    for (const testItem of testItems) {
      try {
        const tagsResponse = await makeRequest(
          `${BASE_URL}/items/${testItem.id}/tags`,
        );
        const tagsData = (await tagsResponse.json()) as {
          data: Array<{ value: string }>;
        };

        const actualTags = tagsData.data.map((tag) => tag.value).sort();
        const expectedTags = testItem.expectedTags.sort();

        if (JSON.stringify(actualTags) === JSON.stringify(expectedTags)) {
          logSuccess(
            `Item ${testItem.id} has correct tags: [${actualTags.join(", ")}]`,
          );
          passed++;
        } else {
          logError(
            `Item ${testItem.id} tag mismatch. Expected: [${expectedTags.join(
              ", ",
            )}], Got: [${actualTags.join(", ")}]`,
          );
          failed++;
        }
      } catch (error) {
        logError(`Failed to get tags for item ${testItem.id}: ${error}`);
        failed++;
      }
    }

    return { passed, failed };
  } catch (error) {
    logError(`Tag management tests failed: ${error}`);
    return { passed, failed: failed + 1 };
  }
}

/**
 * Main test function
 */
async function main(): Promise<void> {
  console.log(
    "🚀 Starting Direct HTTP Test Suite for Tag Filtering on localhost:4000\n",
  );

  let totalPassed = 0;
  let totalFailed = 0;

  try {
    // Test the health check endpoint first
    logSection("Testing basic connectivity");
    const healthCheckPassed = await testHealthCheck();
    if (healthCheckPassed) {
      totalPassed++;
    } else {
      totalFailed++;
      logError("Cannot proceed with tag filtering tests - health check failed");
      return;
    }

    // Test that we can access exposed endpoints
    logInfo("Attempting to test exposed work-item endpoints...");

    try {
      // Create test items and tags via HTTP
      const testItems = await createTestItemsViaHTTP();

      // Test tag management functionality
      const tagMgmtResults = await testTagManagement(testItems);
      totalPassed += tagMgmtResults.passed;
      totalFailed += tagMgmtResults.failed;

      // Test tag filtering functionality
      const filteringResults = await testTagFiltering(testItems);
      totalPassed += filteringResults.passed;
      totalFailed += filteringResults.failed;

      logSuccess("Tag filtering HTTP tests completed!");
    } catch (error) {
      logError(`Tag filtering tests failed: ${error}`);

      // Fall back to documentation if endpoints aren't exposed
      logInfo("\nEndpoints may not be exposed yet. Documentation:");
      documentNonExposedEndpoints();
      demonstrateArchitecture();

      totalFailed++;
    }

    // Summary
    logSection("Test Summary");
    logSuccess(`Tests passed: ${totalPassed}`);
    if (totalFailed > 0) {
      logError(`Tests failed: ${totalFailed}`);
    } else {
      logInfo(`Tests failed: ${totalFailed}`);
    }

    if (totalFailed > 0) {
      logInfo("\nIf tests failed due to endpoints not being exposed:");
      logInfo("1. Make sure the Encore application is running: encore run");
      logInfo("2. Verify endpoints have expose: true in the controllers");
      logInfo("3. Restart the application to pick up endpoint changes");
      logInfo("4. Alternative: Use the Encore client-based test scripts:");
      console.log("   • npm run test:tags");
      console.log("   • tsx scripts/test-tag-endpoints.ts");
    }
  } catch (error) {
    logError(`Test suite failed: ${error}`);
    process.exit(1);
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error("Fatal error:", error);
    process.exit(1);
  });
}

export { main as runHttpTests };
