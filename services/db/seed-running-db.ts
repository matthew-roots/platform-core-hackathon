#!/usr/bin/env tsx

// Script to seed data directly to a running database
import { PrismaClient } from './client/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { faker } from '@faker-js/faker';
import { randomBytes } from 'crypto';
import { hash } from '@node-rs/bcrypt';

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('DATABASE_URL environment variable is required');
  process.exit(1);
}

console.log(`Connecting to database: ${dbUrl.split('@')[1]}`);

const adapter = new PrismaPg({ connectionString: dbUrl });
const prisma = new PrismaClient({
  adapter,
});

async function generateApiKeyData() {
  const API_KEY_LENGTH_BYTES = 32;
  const API_KEY_PREFIX_LENGTH = 8;
  
  const bytes = randomBytes(API_KEY_LENGTH_BYTES);
  const apiKey = bytes.toString("base64url").replace(/=/g, "");
  const apiKeyPrefix = apiKey.substring(0, API_KEY_PREFIX_LENGTH);
  const apiKeyHash = await hash(apiKey, 12);
  
  return { apiKey, apiKeyPrefix, apiKeyHash };
}

async function seedData() {
  console.log('Starting database seeding...');

  try {
    // Create a test organization first
    const organizationId = '11111111-1111-4111-8111-111111111111';
    const systemUserId = '22222222-2222-4222-8222-222222222222';
    
    const organization = await prisma.organization.upsert({
      where: { id: organizationId },
      update: {},
      create: {
        id: organizationId,
        name: "Test Organization",
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: systemUserId,
        updatedBy: systemUserId,
      },
    });
    console.log(`✓ Created/updated tenant: ${tenant.name} (${tenant.id})`);

    // Create a project first
    const projectId = '33333333-3333-4333-8333-333333333333';
    const project = await prisma.project.upsert({
      where: { id: projectId },
      update: {},
      create: {
        id: projectId,
        tenantId: tenant.id,
        name: "Test Project",
        createdAt: new Date(),
        createdBy: systemUserId,
        updatedAt: new Date(),
        updatedBy: systemUserId,
      },
    });
    console.log(`✓ Created/updated project: ${project.name} (${project.id})`);

    // Create a flow
    const flowId = '44444444-4444-4444-8444-444444444444';
    const flow = await prisma.flows.upsert({
      where: { id: flowId },
      update: {},
      create: {
        id: flowId,
        tenant_id: tenant.id,
        project_id: project.id,
        name: "Test Flow",
        description: "Test flow description",
        version: "1.0.0",
        status: "active",
        definition: { steps: [] },
        created_at: new Date(),
        created_by: systemUserId,
        updated_at: new Date(),
        updated_by: systemUserId,
      },
    });

    // Create a flow execution
    const flowExecutionId = '55555555-5555-4555-8555-555555555555';
    const flowExecution = await prisma.flowExecution.upsert({
      where: { id: flowExecutionId },
      update: {},
      create: {
        id: flowExecutionId,
        tenantId: tenant.id,
        flowId: flowId,
        status: "completed",
        input: { test: true },
        output: { result: "success" },
        error: null,
        temporal_workflow_id: "wf-test-123",
        temporal_run_id: "run-test-123",
        startedAt: new Date(Date.now() - 3600000), // 1 hour ago
        completedAt: new Date(Date.now() - 1800000), // 30 minutes ago
        createdAt: new Date(Date.now() - 3600000),
        createdBy: systemUserId,
        updatedAt: new Date(),
        updatedBy: systemUserId,
      },
    });

    // Create work items
    const items = [
      {
        id: '66666666-6666-4666-8666-666666666666',
        externalId: 'invoice-001',
        type: 'invoice',
        data: { amount: 1000.50, vendor: "Test Company", currency: "USD" },
        metadata: { priority: "high", source: "test" },
      },
      {
        id: '77777777-7777-4777-8777-777777777777',
        externalId: 'order-001',
        type: 'order',
        data: { amount: 500.25, vendor: "Test Supplier", currency: "USD" },
        metadata: { priority: "medium", source: "test" },
      },
    ];

    for (const itemData of items) {
      const item = await prisma.item.upsert({
        where: { id: itemData.id },
        update: {},
        create: {
          id: itemData.id,
          tenantId: tenant.id,
          flowExecutionId: flowExecution.id,
          stepExecutionId: null,
          externalId: itemData.externalId,
          type: itemData.type,
          status: "completed",
          data: itemData.data,
          metadata: itemData.metadata,
          createdAt: new Date(Date.now() - 3600000),
          updatedAt: new Date(),
          processedAt: new Date(),
        },
      });
      console.log(`✓ Created/updated item: ${item.externalId} (${item.id})`);

      // Create documents for each item
      const documents = [
        {
          id: itemData.type === 'invoice' ? '88888888-8888-4888-8888-888888888888' : 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          externalId: `doc-${itemData.externalId}-1`,
          type: 'pdf',
          name: `${itemData.externalId}.pdf`,
          mimeType: 'application/pdf',
          size: itemData.type === 'invoice' ? 1024000 : 2048000,
          storageUri: `blob://test/${itemData.externalId}.pdf`,
          pageCount: itemData.type === 'invoice' ? 2 : 3,
        },
        {
          id: itemData.type === 'invoice' ? '99999999-9999-4999-8999-999999999999' : null,
          externalId: `doc-${itemData.externalId}-2`,
          type: 'image',
          name: `${itemData.externalId}_page2.jpg`,
          mimeType: 'image/jpeg',
          size: 512000,
          storageUri: `blob://test/${itemData.externalId}_page2.jpg`,
          pageCount: 1,
        },
      ].filter(d => d.id); // Filter out null entries

      for (const docData of documents) {
        const document = await prisma.document.upsert({
          where: { id: docData.id! },
          update: {},
          create: {
            id: docData.id!,
            itemId: item.id,
            tenantId: tenant.id,
            flowExecutionId: flowExecution.id,
            stepExecutionId: null,
            externalId: docData.externalId,
            type: docData.type,
            name: docData.name,
            mimeType: docData.mimeType,
            size: BigInt(docData.size),
            storageUri: docData.storageUri,
            content: null,
            status: 'completed',
            pageCount: docData.pageCount,
            language: 'en',
            createdAt: new Date(Date.now() - 3600000),
            updatedAt: new Date(),
            processedAt: new Date(),
          },
        });
        console.log(`✓ Created/updated document: ${document.name} (${document.id})`);

        // Create fields for each document
        const fieldsData = [
          {
            id: faker.string.uuid(),
            key: 'amount',
            type: 'number',
            value: itemData.data.amount,
            confidence: 0.95,
            pageNumber: 1,
          },
          {
            id: faker.string.uuid(),
            key: 'vendor',
            type: 'string',
            value: itemData.data.vendor,
            confidence: 0.98,
            pageNumber: 1,
          },
          {
            id: faker.string.uuid(),
            key: itemData.type === 'invoice' ? 'invoice_number' : 'order_number',
            type: 'string',
            value: itemData.type === 'invoice' ? 'INV-12345' : 'ORD-67890',
            confidence: 0.99,
            pageNumber: itemData.type === 'invoice' && docData.type === 'image' ? 1 : 2,
          },
        ];

        for (const fieldData of fieldsData) {
          await prisma.field.upsert({
            where: { id: fieldData.id },
            update: {},
            create: {
              id: fieldData.id,
              documentId: document.id,
              itemId: item.id,
              tenantId: tenant.id,
              key: fieldData.key,
              type: fieldData.type,
              value: fieldData.value,
              confidence: fieldData.confidence,
              boundingBox: null,
              pageNumber: fieldData.pageNumber,
              isValid: true,
              validationError: null,
              createdAt: new Date(Date.now() - 3600000),
              updatedAt: new Date(),
              extractedAt: new Date(),
              validatedAt: new Date(),
            },
          });
        }
      }
    }

    // Create permissions for work-item endpoints
    const permissions = await Promise.all([
      prisma.permission.upsert({
        where: { scope_action: { scope: "work-item", action: "read" } },
        update: {},
        create: {
          id: 'perm1111-1111-4111-8111-111111111111',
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
          id: 'perm2222-2222-4222-8222-222222222222',
          scope: "work-item",
          action: "list",
          createdAt: new Date(),
          createdBy: systemUserId,
        },
      }),
    ]);

    console.log(`✓ Created/found ${permissions.length} permissions`);

    // Generate API key
    const { apiKey, apiKeyHash, apiKeyPrefix } = await generateApiKeyData();

    // Create API key
    const apiKeyId = 'apikey11-1111-4111-8111-111111111111';
    const createdApiKey = await prisma.apiKey.upsert({
      where: { id: apiKeyId },
      update: {
        apiKeyHash, // Update the hash in case we regenerated
      },
      create: {
        id: apiKeyId,
        tenantId: tenant.id,
        apiKeyPrefix,
        apiKeyHash,
        projectIds: [project.id],
        expiresAt: null,
        createdAt: new Date(),
        createdBy: systemUserId,
      },
    });

    // Delete existing permissions for this API key and recreate
    await prisma.apiKeyPermission.deleteMany({
      where: { apiKeyId: createdApiKey.id },
    });

    // Assign permissions to API key
    await prisma.apiKeyPermission.createMany({
      data: permissions.map((permission) => ({
        apiKeyId: createdApiKey.id,
        tenantId: tenant.id,
        permissionId: permission.id,
        createdAt: new Date(),
        createdBy: systemUserId,
      })),
    });

    console.log(`✓ Seeding completed successfully!`);
    console.log(`  Tenant: ${tenant.id}`);
    console.log(`  Project: ${project.id}`);
    console.log(`  Items: ${items.length}`);
    console.log(`  API Key: ${apiKey}`);
    console.log('');
    console.log('Test with:');
    console.log(`curl -H "X-API-Key: ${apiKey}" "http://127.0.0.1:4000/items/${items[0].id}/full?projectId=${project.id}&includeFields=false"`);

    return { tenant, project, items, apiKey };

  } catch (error) {
    console.error("❌ Seeding failed:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

seedData().catch(console.error);