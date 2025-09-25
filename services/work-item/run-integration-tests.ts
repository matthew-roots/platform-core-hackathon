#!/usr/bin/env tsx

/**
 * Integration test runner for work-item endpoints
 * This runs the integration tests against the development environment
 * where we have seeded data available.
 */

import { prisma } from "@/db/connection";

console.log("Running integration tests against development environment...");
console.log("Make sure you have:");
console.log("1. Development server running: 'make dev' or 'encore run'");
console.log("2. Seeded data: 'encore exec -- npx tsx ./seed-minimal.ts' in /services/db");

// Integration test runner that tests all work-item document endpoints
async function runIntegrationTests() {
  let testTenantId: string;
  let testProjectId: string; 
  let testItemId: string;
  let testDocumentId: string;

  try {
    // Test server connectivity first
    console.log("Testing server connectivity...");
    const healthResponse = await fetch("http://127.0.0.1:4000/health");
    if (!healthResponse.ok) {
      throw new Error(`Development server not responding: ${healthResponse.status}`);
    }
    console.log("✓ Development server is running");

    // Get test data from the database - just find ANY data that exists
    console.log("Finding any existing test data in database...");
    const tenant = await prisma.tenant.findFirst({});
    if (!tenant) {
      throw new Error("No tenant found in database. Database appears to be empty.");
    }
    testTenantId = tenant.id;
    console.log(`Found tenant: ${tenant.name} (${tenant.id})`);

    const project = await prisma.project.findFirst({
      where: { tenantId: testTenantId }
    });
    if (!project) {
      throw new Error("No project found in database for this tenant.");
    }
    testProjectId = project.id;
    console.log(`Found project: ${project.name} (${project.id})`);

    const item = await prisma.item.findFirst({
      where: { tenantId: testTenantId }
    });
    if (!item) {
      throw new Error("No work items found in database.");
    }
    testItemId = item.id;
    console.log(`Found item: ${item.type} (${item.id})`);

    const document = await prisma.document.findFirst({
      where: { itemId: testItemId }
    });
    if (!document) {
      throw new Error("No documents found for the test item.");
    }
    testDocumentId = document.id;
    console.log(`Found document: ${document.name} (${document.id})`);

    console.log(`Using test data: tenant=${testTenantId}, project=${testProjectId}, item=${testItemId}, document=${testDocumentId}`);

    // Now run the actual integration tests
    const tests = [
      {
        name: "GET /items/:id/full with includeFields=false",
        url: `http://127.0.0.1:4000/items/${testItemId}/full?projectId=${testProjectId}&includeFields=false`,
        test: (data: any) => {
          if (!data.success) throw new Error("Expected success=true");
          if (!data.data.id) throw new Error("Expected data.id");
          if (!data.data.documents || !Array.isArray(data.data.documents)) throw new Error("Expected data.documents array");
          // Should not have fields when includeFields=false
          data.data.documents.forEach((doc: any) => {
            if (doc.fields) throw new Error("Expected no fields when includeFields=false");
          });
        }
      },
      {
        name: "GET /items/:id/full with includeFields=true",
        url: `http://127.0.0.1:4000/items/${testItemId}/full?projectId=${testProjectId}&includeFields=true`,
        test: (data: any) => {
          if (!data.success) throw new Error("Expected success=true");
          if (!data.data.documents || !Array.isArray(data.data.documents)) throw new Error("Expected data.documents array");
        }
      },
      {
        name: "GET /items/:id/with-fields",
        url: `http://127.0.0.1:4000/items/${testItemId}/with-fields?projectId=${testProjectId}`,
        test: (data: any) => {
          if (!data.success) throw new Error("Expected success=true");
          if (!data.data.fields || !Array.isArray(data.data.fields)) throw new Error("Expected data.fields array");
          if (data.data.fields.length > 0) {
            const field = data.data.fields[0];
            if (!field.key) throw new Error("Expected field.key");
            if (!field.itemId) throw new Error("Expected field.itemId");
            if (field.itemId !== testItemId) throw new Error("Expected field.itemId to match testItemId");
          }
        }
      },
      {
        name: "GET /items/:id/with-fields-and-documents",
        url: `http://127.0.0.1:4000/items/${testItemId}/with-fields-and-documents?projectId=${testProjectId}`,
        test: (data: any) => {
          if (!data.success) throw new Error("Expected success=true");
          if (!data.data.documents || !Array.isArray(data.data.documents)) throw new Error("Expected data.documents array");
          if (!data.data.fields || !Array.isArray(data.data.fields)) throw new Error("Expected data.fields array");
        }
      },
      {
        name: "GET /items/:id/documents",
        url: `http://127.0.0.1:4000/items/${testItemId}/documents?projectId=${testProjectId}`,
        test: (data: any) => {
          if (!data.success) throw new Error("Expected success=true");
          if (!data.data.documents || !Array.isArray(data.data.documents)) throw new Error("Expected data.documents array");
          if (typeof data.data.total !== "number") throw new Error("Expected data.total to be a number");
          if (data.data.total <= 0) throw new Error("Expected data.total > 0");
        }
      },
      {
        name: "GET /items/:id/fields",
        url: `http://127.0.0.1:4000/items/${testItemId}/fields?projectId=${testProjectId}`,
        test: (data: any) => {
          if (!data.success) throw new Error("Expected success=true");
          if (!data.data.fields || !Array.isArray(data.data.fields)) throw new Error("Expected data.fields array");
          if (typeof data.data.total !== "number") throw new Error("Expected data.total to be a number");
        }
      },
      {
        name: "GET /items/:itemId/documents/:id",
        url: `http://127.0.0.1:4000/items/${testItemId}/documents/${testDocumentId}?projectId=${testProjectId}`,
        test: (data: any) => {
          if (!data.success) throw new Error("Expected success=true");
          if (data.data.id !== testDocumentId) throw new Error("Expected data.id to match testDocumentId");
          if (data.data.itemId !== testItemId) throw new Error("Expected data.itemId to match testItemId");
          if (!data.data.type) throw new Error("Expected data.type");
          if (!data.data.name) throw new Error("Expected data.name");
        }
      }
    ];

    // Run each test
    let passed = 0;
    let failed = 0;

    for (const test of tests) {
      try {
        console.log(`\nTesting: ${test.name}`);
        console.log(`URL: ${test.url}`);
        
        const response = await fetch(test.url);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        test.test(data);
        
        console.log("✓ PASSED");
        passed++;
      } catch (error) {
        console.log(`❌ FAILED: ${error}`);
        failed++;
      }
    }

    console.log(`\n=== INTEGRATION TEST RESULTS ===`);
    console.log(`✓ Passed: ${passed}`);
    console.log(`❌ Failed: ${failed}`);
    console.log(`Total: ${tests.length}`);

    if (failed > 0) {
      throw new Error(`${failed} integration tests failed`);
    }

    console.log("\n✅ All integration tests passed!");

  } catch (error) {
    console.error("❌ Integration test failed:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the tests
runIntegrationTests().catch(console.error);