#!/usr/bin/env tsx

// Simple script to create an API key for testing
import { prisma } from "./connection";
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

async function createTestApiKey() {
  console.log("Creating test API key...");

  try {
    // Get the tenant and project we just created
    const tenant = await prisma.tenant.findFirst({
      where: { name: "Test Tenant" }
    });
    const project = await prisma.project.findFirst({
      where: { tenantId: tenant?.id }
    });

    if (!tenant || !project) {
      throw new Error("No tenant or project found. Run seed-minimal.ts first.");
    }

    console.log("Found tenant:", tenant.id);
    console.log("Found project:", project.id);

    const systemUserId = faker.string.uuid();

    // Create permissions for work-item endpoints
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

    console.log("Created/found permissions:", permissions.map(p => `${p.scope}:${p.action}`));

    // Generate API key
    const { apiKey, apiKeyHash, apiKeyPrefix } = await generateApiKeyData();

    // Create API key
    const createdApiKey = await prisma.apiKey.create({
      data: {
        id: faker.string.uuid(),
        tenantId: tenant.id,
        apiKeyPrefix,
        apiKeyHash,
        projectIds: [project.id],
        expiresAt: null,
        createdAt: new Date(),
        createdBy: systemUserId,
      },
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

    console.log("✓ Created API key with permissions");
    console.log("API Key:", apiKey);
    console.log("Tenant ID:", tenant.id);
    console.log("Project ID:", project.id);
    console.log("");
    console.log("Test the API key with:");
    console.log(`curl -H "X-API-Key: ${apiKey}" "http://127.0.0.1:4000/items/$(curl -H "X-API-Key: ${apiKey}" "http://127.0.0.1:4000/persistence/test" | jq -r '.workItems | keys[0]')/full?projectId=${project.id}&includeFields=false"`);

  } catch (error) {
    console.error("❌ Failed to create API key:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

createTestApiKey().catch(console.error);