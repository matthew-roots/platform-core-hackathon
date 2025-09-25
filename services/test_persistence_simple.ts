import { prisma } from "./db/connection";

async function testPersistence() {
  try {
    console.log("Testing persistence layer (workflows schema only)...");
    
    // Create a test tenant if not exists
    let tenant = await prisma.tenant.findFirst({
      where: { name: "Test Tenant" }
    });
    
    if (!tenant) {
      console.log("Creating test tenant...");
      tenant = await prisma.tenant.create({
        data: {
          name: "Test Tenant",
          createdBy: "00000000-0000-0000-0000-000000000000"
        }
      });
    }
    
    console.log("Tenant:", tenant.id);
    
    // Create a test flow if not exists
    let flow = await prisma.flows.findFirst();
    
    if (!flow) {
      console.log("Creating test flow...");
      flow = await prisma.flows.create({
        data: {
          tenantId: tenant.id,
          name: "Test Flow",
          description: "Test flow for persistence",
          version: 1,
          schema: {},
          createdBy: "00000000-0000-0000-0000-000000000000"
        }
      });
    }
    
    console.log("Flow:", flow.id);
    
    // Create a test flow execution
    console.log("Creating test flow execution...");
    const flowExecution = await prisma.flowExecution.create({
      data: {
        tenantId: tenant.id,
        flowId: flow.id,
        status: "running",
        createdBy: "00000000-0000-0000-0000-000000000000"
      }
    });
    
    console.log("Flow Execution:", flowExecution.id);
    
    // Create a test item
    console.log("Creating test item...");
    const item = await prisma.item.create({
      data: {
        tenantId: tenant.id,
        flowExecutionId: flowExecution.id,
        type: "invoice",
        status: "pending",
        data: { amount: 1000, currency: "USD" },
        metadata: { source: "test" }
      }
    });
    
    console.log("Item:", item.id);
    
    // Create a test document
    console.log("Creating test document...");
    const document = await prisma.document.create({
      data: {
        itemId: item.id,
        tenantId: tenant.id,
        flowExecutionId: flowExecution.id,
        type: "pdf",
        name: "test-invoice.pdf",
        status: "completed"
      }
    });
    
    console.log("Document:", document.id);
    
    // Create test fields
    console.log("Creating test fields...");
    const field1 = await prisma.field.create({
      data: {
        documentId: document.id,
        itemId: item.id,
        tenantId: tenant.id,
        key: "invoice_number",
        type: "string",
        value: "INV-2024-001",
        confidence: 0.95
      }
    });
    
    const field2 = await prisma.field.create({
      data: {
        documentId: document.id,
        itemId: item.id,
        tenantId: tenant.id,
        key: "amount",
        type: "number",
        value: 1000,
        confidence: 0.98
      }
    });
    
    console.log("Fields created:", field1.id, field2.id);
    
    // Test the count queries
    const itemCount = await prisma.item.count();
    const documentCount = await prisma.document.count();
    const fieldCount = await prisma.field.count();
    
    console.log(`\nDatabase statistics:`);
    console.log(`Items: ${itemCount}`);
    console.log(`Documents: ${documentCount}`);
    console.log(`Fields: ${fieldCount}`);
    
    // Test fetching with relations
    const itemWithRelations = await prisma.item.findUnique({
      where: { id: item.id },
      include: {
        documents: {
          include: {
            fields: true
          }
        }
      }
    });
    
    console.log("\nItem with relations:", JSON.stringify(itemWithRelations, null, 2));
    
    console.log("\n✅ All persistence tests passed!");
    
  } catch (error) {
    console.error("Error testing persistence:", error);
  } finally {
    await prisma.$disconnect();
  }
}

testPersistence();