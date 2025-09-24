#!/usr/bin/env tsx

/**
 * Full integration test script that seeds data and runs integration tests
 * in a single execution environment to avoid database environment isolation
 */

import { prisma } from "@/db/connection";
import { faker } from "@faker-js/faker";
import { randomBytes } from "crypto";
import { hash } from "@node-rs/bcrypt";

// Simple API key generation function
async function generateApiKeyData() {
  const API_KEY_LENGTH_BYTES = 32;
  const API_KEY_PREFIX_LENGTH = 8;
  
  const bytes = randomBytes(API_KEY_LENGTH_BYTES);
  const apiKey = bytes.toString("base64url").replace(/=/g, "");
  const apiKeyPrefix = apiKey.substring(0, API_KEY_PREFIX_LENGTH);
  const apiKeyHash = await hash(apiKey, 12);
  
  return { apiKey, apiKeyPrefix, apiKeyHash };
}

console.log("Running full integration test suite...");
console.log("Step 1: Seeding test data...");

// First, seed the test data
async function seedTestData() {
  try {
    // Create a test tenant
    const tenantId = faker.string.uuid();
    const systemUserId = faker.string.uuid();
    
    const tenant = await prisma.tenant.upsert({
      where: { id: tenantId },
      update: {},
      create: {
        id: tenantId,
        name: "Integration Test Tenant",
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: systemUserId,
        updatedBy: systemUserId,
      },
    });
    console.log(`✓ Created tenant: ${tenant.name} (${tenant.id})`);

    // Create a project
    const project = await prisma.project.create({
      data: {
        id: faker.string.uuid(),
        tenantId: tenant.id,
        name: "Integration Test Project",
        createdAt: faker.date.past(),
        createdBy: systemUserId,
        updatedAt: faker.date.recent(),
        updatedBy: systemUserId,
      },
    });
    console.log(`✓ Created project: ${project.name} (${project.id})`);

    // Create a flow
    const flowId = faker.string.uuid();
    const flow = await prisma.flows.create({
      data: {
        id: flowId,
        tenant_id: tenant.id,
        project_id: project.id,
        name: "Test Integration Flow",
        description: "Flow for integration testing",
        version: "1.0.0",
        status: "active",
        definition: {
          steps: [
            { name: "document_extraction", type: "activity", config: {} },
            { name: "field_validation", type: "activity", config: {} },
          ],
        },
        created_at: faker.date.past(),
        created_by: systemUserId,
        updated_at: faker.date.recent(),
        updated_by: systemUserId,
      },
    });

    // Create a flow execution
    const flowExecution = await prisma.flowExecution.create({
      data: {
        id: faker.string.uuid(),
        tenantId: tenant.id,
        flowId: flowId,
        status: "completed",
        startedAt: faker.date.past(),
        completedAt: faker.date.recent(),
        input: { source: "integration-test" },
        output: { itemsProcessed: 3 },
        error: null,
        temporal_workflow_id: `wf-integration-${faker.string.alphanumeric(6)}`,
        temporal_run_id: `run-integration-${faker.string.alphanumeric(6)}`,
        createdAt: faker.date.past(),
        createdBy: systemUserId,
        updatedAt: faker.date.recent(),
        updatedBy: systemUserId,
      },
    });

    // Create test items with documents and fields
    const items = [];
    for (let i = 1; i <= 3; i++) {
      const itemType = faker.helpers.arrayElement(['invoice', 'order', 'contract']);
      const item = await prisma.item.create({
        data: {
          id: faker.string.uuid(),
          tenantId: tenant.id,
          flowExecutionId: flowExecution.id,
          stepExecutionId: null,
          externalId: `integration-test-${itemType}-${i}`,
          type: itemType,
          status: "completed",
          data: {
            amount: faker.number.float({ min: 100, max: 5000, fractionDigits: 2 }),
            vendor: faker.company.name(),
            currency: "USD",
          },
          metadata: { source: "integration-test" },
          createdAt: faker.date.past(),
          updatedAt: faker.date.recent(),
          processedAt: faker.date.recent(),
        },
      });
      items.push(item);

      // Create documents for each item
      for (let j = 1; j <= 2; j++) {
        const docType = faker.helpers.arrayElement(['pdf', 'image']);
        const document = await prisma.document.create({
          data: {
            id: faker.string.uuid(),
            itemId: item.id,
            tenantId: tenant.id,
            flowExecutionId: flowExecution.id,
            stepExecutionId: null,
            externalId: `integration-doc-${item.externalId}-${j}`,
            type: docType,
            name: `${item.type}_document_${j}.${docType}`,
            mimeType: docType === 'pdf' ? 'application/pdf' : 'image/jpeg',
            size: BigInt(faker.number.int({ min: 1024, max: 1000000 })),
            storageUri: `blob://${tenant.id}/${item.id}/doc-${j}.${docType}`,
            content: null,
            status: 'completed',
            pageCount: docType === 'pdf' ? faker.number.int({ min: 1, max: 5 }) : 1,
            language: 'en',
            createdAt: item.createdAt,
            updatedAt: faker.date.recent(),
            processedAt: faker.date.recent(),
          },
        });

        // Create fields for this document
        const fieldKeys = ['amount', 'date', 'vendor', 'invoice_number'];
        for (const fieldKey of fieldKeys) {
          let value: any;
          let fieldType = 'string';
          
          switch (fieldKey) {
            case 'amount':
              value = faker.number.float({ min: 100, max: 5000, fractionDigits: 2 });
              fieldType = 'number';
              break;
            case 'date':
              value = faker.date.recent().toISOString();
              fieldType = 'date';
              break;
            case 'vendor':
              value = faker.company.name();
              break;
            default:
              value = `TEST-${fieldKey.toUpperCase()}-${faker.string.alphanumeric(6)}`;
          }

          await prisma.field.create({
            data: {
              id: faker.string.uuid(),
              documentId: document.id,
              itemId: item.id,
              tenantId: tenant.id,
              key: fieldKey,
              type: fieldType,
              value,
              confidence: faker.number.float({ min: 0.85, max: 1.0 }),
              pageNumber: document.pageCount ? faker.number.int({ min: 1, max: document.pageCount }) : 1,
              isValid: true,
              validationError: null,
              createdAt: document.createdAt,
              updatedAt: faker.date.recent(),
              extractedAt: document.processedAt || faker.date.recent(),
              validatedAt: faker.date.recent(),
            },
          });
        }
      }
    }

    console.log(`✓ Created ${items.length} items with documents and fields`);
    
    // Create necessary permissions for work-item endpoints
    const permissions = await Promise.all([
      prisma.permission.upsert({
        where: { scope_action: { scope: "work-item", action: "read" } },
        update: {},
        create: {
          id: faker.string.uuid(),
          scope: "work-item",
          action: "read",
          createdAt: new Date(),
          createdBy: systemUserId,
        },
      }),
      prisma.permission.upsert({
        where: { scope_action: { scope: "work-item", action: "list" } },
        update: {},
        create: {
          id: faker.string.uuid(),
          scope: "work-item", 
          action: "list",
          createdAt: new Date(),
          createdBy: systemUserId,
        },
      }),
    ]);
    console.log(`✓ Created ${permissions.length} permissions`);

    // Create an API key with the necessary permissions
    const { apiKey, apiKeyHash, apiKeyPrefix } = await generateApiKeyData();
    const createdApiKey = await prisma.apiKey.create({
      data: {
        id: faker.string.uuid(),
        tenantId: tenant.id,
        apiKeyPrefix,
        apiKeyHash,
        projectIds: [project.id],
        expiresAt: null, // No expiration for test key
        createdAt: new Date(),
        createdBy: systemUserId,
      },
    });

    // Assign permissions to the API key
    await prisma.apiKeyPermission.createMany({
      data: permissions.map((permission) => ({
        apiKeyId: createdApiKey.id,
        tenantId: tenant.id,
        permissionId: permission.id,
        createdAt: new Date(),
        createdBy: systemUserId,
      })),
    });

    console.log(`✓ Created API key with permissions: ${apiKey.substring(0, 12)}...`);
    console.log(`  Permissions: ${permissions.map(p => `${p.scope}:${p.action}`).join(", ")}`);
    
    return {
      tenantId: tenant.id,
      projectId: project.id,
      itemId: items[0].id,
      items,
      apiKey, // Return the full API key for testing
    };
    
  } catch (error) {
    console.error("❌ Test data seeding failed:", error);
    throw error;
  }
}

// Integration test runner
async function runIntegrationTests(testData: { tenantId: string, projectId: string, itemId: string, apiKey: string }) {
  const { tenantId, projectId, itemId, apiKey } = testData;
  
  // Find a document for the specific document tests
  const document = await prisma.document.findFirst({
    where: { itemId }
  });
  if (!document) {
    throw new Error("No document found for test item");
  }
  
  console.log(`\nStep 2: Running integration tests with data:`);
  console.log(`  Tenant: ${tenantId}`);
  console.log(`  Project: ${projectId}`);
  console.log(`  Item: ${itemId}`);
  console.log(`  Document: ${document.id}`);
  console.log(`  API Key: ${apiKey.substring(0, 12)}...`);

  const tests = [
    {
      name: "GET /items/:id/full with includeFields=false",
      url: `http://127.0.0.1:4000/items/${itemId}/full?projectId=${projectId}&includeFields=false`,
      test: (data: any) => {
        if (!data.success) throw new Error("Expected success=true");
        if (!data.data.id) throw new Error("Expected data.id");
        if (!data.data.documents || !Array.isArray(data.data.documents)) throw new Error("Expected data.documents array");
        data.data.documents.forEach((doc: any) => {
          if (doc.fields) throw new Error("Expected no fields when includeFields=false");
        });
      }
    },
    {
      name: "GET /items/:id/full with includeFields=true",
      url: `http://127.0.0.1:4000/items/${itemId}/full?projectId=${projectId}&includeFields=true`,
      test: (data: any) => {
        if (!data.success) throw new Error("Expected success=true");
        if (!data.data.documents || !Array.isArray(data.data.documents)) throw new Error("Expected data.documents array");
      }
    },
    {
      name: "GET /items/:id/with-fields",
      url: `http://127.0.0.1:4000/items/${itemId}/with-fields?projectId=${projectId}`,
      test: (data: any) => {
        if (!data.success) throw new Error("Expected success=true");
        if (!data.data.fields || !Array.isArray(data.data.fields)) throw new Error("Expected data.fields array");
        if (data.data.fields.length > 0) {
          const field = data.data.fields[0];
          if (!field.key) throw new Error("Expected field.key");
          if (!field.itemId) throw new Error("Expected field.itemId");
          if (field.itemId !== itemId) throw new Error("Expected field.itemId to match testItemId");
        }
      }
    },
    {
      name: "GET /items/:id/with-fields-and-documents",
      url: `http://127.0.0.1:4000/items/${itemId}/with-fields-and-documents?projectId=${projectId}`,
      test: (data: any) => {
        if (!data.success) throw new Error("Expected success=true");
        if (!data.data.documents || !Array.isArray(data.data.documents)) throw new Error("Expected data.documents array");
        if (!data.data.fields || !Array.isArray(data.data.fields)) throw new Error("Expected data.fields array");
      }
    },
    {
      name: "GET /items/:id/documents",
      url: `http://127.0.0.1:4000/items/${itemId}/documents?projectId=${projectId}`,
      test: (data: any) => {
        if (!data.success) throw new Error("Expected success=true");
        if (!data.data.documents || !Array.isArray(data.data.documents)) throw new Error("Expected data.documents array");
        if (typeof data.data.total !== "number") throw new Error("Expected data.total to be a number");
        if (data.data.total <= 0) throw new Error("Expected data.total > 0");
      }
    },
    {
      name: "GET /items/:id/fields",
      url: `http://127.0.0.1:4000/items/${itemId}/fields?projectId=${projectId}`,
      test: (data: any) => {
        if (!data.success) throw new Error("Expected success=true");
        if (!data.data.fields || !Array.isArray(data.data.fields)) throw new Error("Expected data.fields array");
        if (typeof data.data.total !== "number") throw new Error("Expected data.total to be a number");
      }
    },
    {
      name: "GET /items/:itemId/documents/:id",
      url: `http://127.0.0.1:4000/items/${itemId}/documents/${document.id}?projectId=${projectId}`,
      test: (data: any) => {
        if (!data.success) throw new Error("Expected success=true");
        if (data.data.id !== document.id) throw new Error("Expected data.id to match document.id");
        if (data.data.itemId !== itemId) throw new Error("Expected data.itemId to match itemId");
        if (!data.data.type) throw new Error("Expected data.type");
        if (!data.data.name) throw new Error("Expected data.name");
      }
    }
  ];

  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    try {
      console.log(`\n🧪 Testing: ${test.name}`);
      
      const response = await fetch(test.url, {
        headers: {
          'X-API-Key': apiKey,
        }
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      test.test(data);
      
      console.log("✅ PASSED");
      passed++;
    } catch (error) {
      console.log(`❌ FAILED: ${error}`);
      failed++;
    }
  }

  console.log(`\n=== INTEGRATION TEST RESULTS ===`);
  console.log(`✅ Passed: ${passed}`);
  console.log(`❌ Failed: ${failed}`);
  console.log(`📊 Total: ${tests.length}`);

  if (failed > 0) {
    throw new Error(`${failed} integration tests failed`);
  }

  console.log("\n🎉 All integration tests passed!");
}

async function main() {
  try {
    // First check server connectivity
    console.log("Testing server connectivity...");
    const healthResponse = await fetch("http://127.0.0.1:4000/health");
    if (!healthResponse.ok) {
      throw new Error(`Development server not responding: ${healthResponse.status}`);
    }
    console.log("✅ Development server is running\n");

    // Seed test data
    const testData = await seedTestData();
    
    // Run integration tests
    await runIntegrationTests(testData);

  } catch (error) {
    console.error("❌ Integration test suite failed:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the tests
main().catch(console.error);