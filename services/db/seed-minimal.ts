// Minimal seed script for persistence data only
import { prisma } from "./connection";
import { faker } from "@faker-js/faker";
import log from "encore.dev/log";

const logger = log.with({ component: "seed-minimal" });

async function seedMinimalPersistenceData() {
  logger.info("Starting minimal persistence data seeding");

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

    // Create a project first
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

    // Create a flow
    const flowId = faker.string.uuid();
    const flow = await prisma.flows.create({
      data: {
        id: flowId,
        organization_id: organization.id,
        project_id: project.id,
        name: "Test Document Processing Flow",
        description: "A test flow for processing documents and extracting fields",
        version: "1.0.0",
        status: "active",
        definition: {
          steps: [
            { name: "document_extraction", type: "activity", config: {} },
            { name: "field_validation", type: "activity", config: {} },
            { name: "data_transformation", type: "activity", config: {} },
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
        organizationId: organization.id,
        flowId: flowId,
        status: "completed",
        startedAt: faker.date.past(),
        completedAt: faker.date.recent(),
        input: {
          source: "api",
          initiator: "test@example.com",
          parameters: { batchSize: 50, timeout: 120 },
        },
        output: {
          itemsProcessed: 10,
          totalDuration: 120000,
          summary: "Test flow execution completed successfully",
        },
        error: null,
        temporal_workflow_id: `wf-${faker.string.alphanumeric(10)}`,
        temporal_run_id: `run-${faker.string.alphanumeric(10)}`,
        createdAt: faker.date.past(),
        createdBy: systemUserId,
        updatedAt: faker.date.recent(),
        updatedBy: systemUserId,
      },
    });

    // Create step executions
    const stepExecutions = [];
    for (let i = 1; i <= 3; i++) {
      const stepExecution = await prisma.stepExecution.create({
        data: {
          id: faker.string.uuid(),
          flowExecutionId: flowExecution.id,
          organizationId: organization.id,
          step_name: faker.helpers.arrayElement(['document_extraction', 'field_validation', 'data_transformation']),
          step_type: faker.helpers.arrayElement(['activity', 'decision', 'integration']),
          status: "completed",
          startedAt: faker.date.past(),
          completedAt: faker.date.recent(),
          input: { documents: [faker.string.uuid()], configuration: { timeout: 30, retries: 1 } },
          output: { extractedFields: 5, confidence: 0.95, processingTime: 30000 },
          error: null,
          retry_count: faker.number.int({ min: 0, max: 2 }),
          createdAt: faker.date.past(),
          updatedAt: faker.date.recent(),
        },
      });
      stepExecutions.push(stepExecution);
    }

    // Create items
    const items = [];
    const itemTypes = ['invoice', 'order', 'contract', 'receipt'];
    
    for (let i = 1; i <= 10; i++) {
      const itemType = faker.helpers.arrayElement(itemTypes);
      const item = await prisma.item.create({
        data: {
          id: faker.string.uuid(),
          organizationId: organization.id,
          flowExecutionId: flowExecution.id,
          stepExecutionId: faker.helpers.arrayElement([...stepExecutions, null])?.id || null,
          externalId: `${itemType}-${faker.string.alphanumeric(8)}`,
          type: itemType,
          status: faker.helpers.arrayElement(['pending', 'processing', 'completed']),
          data: {
            amount: faker.number.float({ min: 100, max: 10000, fractionDigits: 2 }),
            date: faker.date.recent({ days: 30 }).toISOString(),
            vendor: faker.company.name(),
            reference: faker.string.alphanumeric(10),
            currency: "USD",
            description: `Test ${itemType} for API testing`,
          },
          metadata: {
            source: "api",
            priority: faker.helpers.arrayElement(['low', 'medium', 'high']),
            category: "test_data",
            tags: ['test', 'api'],
          },
          createdAt: faker.date.past(),
          updatedAt: faker.date.recent(),
          processedAt: faker.date.recent(),
        },
      });
      items.push(item);
    }

    // Create documents for each item
    const documents = [];
    for (const item of items) {
      const docCount = faker.number.int({ min: 1, max: 3 });
      for (let j = 1; j <= docCount; j++) {
        const docType = faker.helpers.arrayElement(['pdf', 'image', 'text']);
        const document = await prisma.document.create({
          data: {
            id: faker.string.uuid(),
            itemId: item.id,
            organizationId: organization.id,
            flowExecutionId: flowExecution.id,
            stepExecutionId: faker.helpers.arrayElement([...stepExecutions, null])?.id || null,
            externalId: `doc-${item.externalId}-${j}`,
            type: docType,
            name: `${item.type}_document_${j}.${docType}`,
            mimeType: {
              pdf: 'application/pdf',
              image: 'image/jpeg',
              text: 'text/plain',
            }[docType],
            size: BigInt(faker.number.int({ min: 1024, max: 5242880 })),
            storageUri: `blob://${organization.id}/${item.id}/doc-${j}.${docType}`,
            content: docType === 'text' ? faker.lorem.paragraphs(2) : null,
            status: 'completed',
            pageCount: docType === 'pdf' ? faker.number.int({ min: 1, max: 10 }) : docType === 'image' ? 1 : null,
            language: 'en',
            createdAt: item.createdAt,
            updatedAt: faker.date.recent(),
            processedAt: faker.date.recent(),
          },
        });
        documents.push(document);
      }
    }

    // Create fields for each document
    const fields = [];
    const commonFieldKeys = [
      'invoice_number', 'date', 'amount', 'vendor', 'tax_amount', 
      'currency', 'due_date', 'subtotal', 'description', 'line_items'
    ];

    for (const document of documents) {
      const fieldCount = faker.number.int({ min: 3, max: 8 });
      const selectedKeys = faker.helpers.arrayElements(commonFieldKeys, fieldCount);
      
      for (let k = 0; k < selectedKeys.length; k++) {
        const fieldKey = selectedKeys[k];
        const fieldType = {
          invoice_number: 'string',
          date: 'date',
          amount: 'number',
          vendor: 'string',
          tax_amount: 'number',
          currency: 'string',
          due_date: 'date',
          subtotal: 'number',
          description: 'string',
          line_items: 'array',
        }[fieldKey] || 'string';

        let value: any;
        switch (fieldType) {
          case 'number':
            value = faker.number.float({ min: 0, max: 10000, fractionDigits: 2 });
            break;
          case 'date':
            value = faker.date.recent().toISOString();
            break;
          case 'array':
            value = Array.from({ length: faker.number.int({ min: 1, max: 3 }) }, () => ({
              description: faker.commerce.productName(),
              quantity: faker.number.int({ min: 1, max: 5 }),
              price: faker.number.float({ min: 10, max: 1000, fractionDigits: 2 }),
            }));
            break;
          default:
            value = fieldKey === 'vendor' ? faker.company.name() : 
                   fieldKey === 'currency' ? 'USD' :
                   fieldKey === 'invoice_number' ? `INV-${faker.string.alphanumeric(8)}` :
                   faker.lorem.words({ min: 1, max: 3 });
        }

        const field = await prisma.field.create({
          data: {
            id: faker.string.uuid(),
            documentId: document.id,
            itemId: document.itemId,
            organizationId: organization.id,
            key: fieldKey,
            type: fieldType,
            value,
            confidence: faker.number.float({ min: 0.8, max: 1.0 }),
            boundingBox: document.type === 'pdf' || document.type === 'image' ? {
              x: faker.number.int({ min: 0, max: 800 }),
              y: faker.number.int({ min: 0, max: 1000 }),
              width: faker.number.int({ min: 50, max: 200 }),
              height: faker.number.int({ min: 20, max: 100 }),
            } : null,
            pageNumber: document.pageCount ? faker.number.int({ min: 1, max: document.pageCount }) : null,
            isValid: true,
            validationError: null,
            createdAt: document.createdAt,
            updatedAt: faker.date.recent(),
            extractedAt: document.processedAt || faker.date.recent(),
            validatedAt: faker.date.recent(),
          },
        });
        fields.push(field);
      }
    }

    logger.info("Minimal persistence data seeding completed", {
      organizations: 1,
      flowExecutions: 1,
      stepExecutions: stepExecutions.length,
      items: items.length,
      documents: documents.length,
      fields: fields.length,
    });

    return {
      organization,
      flowExecution,
      stepExecutions,
      items,
      documents,
      fields,
    };

  } catch (error) {
    logger.error("Minimal persistence data seeding failed", { error });
    throw error;
  }
}

async function main() {
  try {
    await seedMinimalPersistenceData();
    logger.info("Seeding completed successfully");
  } catch (error) {
    logger.error("Seeding failed", { error });
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}