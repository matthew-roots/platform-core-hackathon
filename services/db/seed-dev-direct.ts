// Direct seed script for development database
import { prisma } from "./connection";
import { faker } from "@faker-js/faker";
import log from "encore.dev/log";

const logger = log.with({ component: "seed-dev-direct" });

async function seedDevelopmentData() {
  logger.info("Starting direct development data seeding");

  try {
    // Create a test organization first
    const organizationId = faker.string.uuid();
    const systemUserId = faker.string.uuid();
    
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

    // Create a project
    const project = await prisma.project.create({
      data: {
        id: faker.string.uuid(),
        organizationId: organization.id,
        name: "Test Project", 
        createdAt: faker.date.past(),
        createdBy: systemUserId,
        updatedAt: faker.date.recent(),
        updatedBy: systemUserId,
      },
    });

    // Create a flow execution (simplified - no flows table needed)
    const flowExecution = await prisma.flowExecution.create({
      data: {
        id: faker.string.uuid(),
        organizationId: organization.id,
        flowId: faker.string.uuid(), // Just use a UUID, flow might not exist
        status: "completed",
        startedAt: faker.date.past(),
        completedAt: faker.date.recent(),
        input: { source: "test", parameters: {} },
        output: { itemsProcessed: 5 },
        error: null,
        temporal_workflow_id: `wf-${faker.string.alphanumeric(10)}`,
        temporal_run_id: `run-${faker.string.alphanumeric(10)}`,
        createdAt: faker.date.past(),
        createdBy: systemUserId,
        updatedAt: faker.date.recent(),
        updatedBy: systemUserId,
      },
    });

    // Create items with documents and fields
    const items = [];
    for (let i = 1; i <= 5; i++) {
      const itemType = faker.helpers.arrayElement(['invoice', 'order', 'contract']);
      const item = await prisma.item.create({
        data: {
          id: faker.string.uuid(),
          organizationId: organization.id,
          flowExecutionId: flowExecution.id,
          stepExecutionId: null,
          externalId: `${itemType}-${faker.string.alphanumeric(8)}`,
          type: itemType,
          status: "completed",
          data: {
            amount: faker.number.float({ min: 100, max: 5000, fractionDigits: 2 }),
            vendor: faker.company.name(),
            currency: "USD",
          },
          metadata: { source: "test", priority: "high" },
          createdAt: faker.date.past(),
          updatedAt: faker.date.recent(),
          processedAt: faker.date.recent(),
        },
      });
      items.push(item);
    }

    // Create documents and fields for each item
    let totalDocuments = 0;
    let totalFields = 0;

    for (const item of items) {
      const docCount = faker.number.int({ min: 1, max: 3 });
      
      for (let j = 1; j <= docCount; j++) {
        const docType = faker.helpers.arrayElement(['pdf', 'image']);
        const document = await prisma.document.create({
          data: {
            id: faker.string.uuid(),
            itemId: item.id,
            organizationId: organization.id,
            flowExecutionId: flowExecution.id,
            stepExecutionId: null,
            externalId: `doc-${item.externalId}-${j}`,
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
        totalDocuments++;

        // Create fields for this document
        const fieldKeys = ['amount', 'date', 'vendor', 'invoice_number', 'currency'];
        const fieldCount = faker.number.int({ min: 2, max: fieldKeys.length });
        const selectedKeys = faker.helpers.arrayElements(fieldKeys, fieldCount);
        
        for (const fieldKey of selectedKeys) {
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
            case 'currency':
              value = 'USD';
              break;
            default:
              value = `${fieldKey.toUpperCase()}-${faker.string.alphanumeric(8)}`;
          }

          await prisma.field.create({
            data: {
              id: faker.string.uuid(),
              documentId: document.id,
              itemId: item.id,
              organizationId: organization.id,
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
          totalFields++;
        }
      }
    }

    logger.info("Development data seeding completed", {
      tenant: tenant.id,
      project: project.id,
      flowExecution: flowExecution.id,
      items: items.length,
      documents: totalDocuments,
      fields: totalFields,
    });

    return {
      tenant,
      project,
      flowExecution,
      items,
      totalDocuments,
      totalFields,
    };

  } catch (error) {
    logger.error("Development data seeding failed", { error });
    throw error;
  }
}

async function main() {
  try {
    const result = await seedDevelopmentData();
    console.log("\n✅ Development seeding completed successfully!");
    console.log(`Created: ${result.items.length} items, ${result.totalDocuments} documents, ${result.totalFields} fields`);
    console.log(`Tenant: ${result.tenant.id}`);
    console.log(`Project: ${result.project.id}`);
    console.log(`Sample Item: ${result.items[0]?.id}`);
  } catch (error) {
    console.error("❌ Seeding failed:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}