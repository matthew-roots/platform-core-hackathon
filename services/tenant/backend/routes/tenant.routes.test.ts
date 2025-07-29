import { beforeAll, describe, expect, test, vi } from "vitest";
import {
  createTenant,
  listTenants,
  getTenantById,
  updateTenant,
  deleteTenant,
} from "@/services/tenant/backend/routes/tenant.routes";
import { tenantService } from "@/services/tenant/backend/services/tenant.service";

import { mockAuthDataWithOverrides } from "!tests/utils/mock-auth-data-with-overrides";

// Mock the createDecisionTreeCustomer function
vi.mock("@/services/tenant/backend/utils/tenant.utils", async () => {
  const actual = await vi.importActual(
    "@/services/tenant/backend/utils/tenant.utils",
  );
  return {
    ...actual,
    createDecisionTreeCustomer: vi.fn().mockResolvedValue({
      id: "mock-decision-tree-id",
      name: "Mock Customer",
    }),
  };
});

describe("Tenant", () => {
  const differentTenantId = "11111111-1111-1111-1111-111111111111";
  const differentUserId = "22222222-2222-2222-2222-222222222222";
  const tenantForTestingName = "Test Tenant";
  let tenantCount = 0;
  // Helper to store created tenant ID for cleanup and testing
  let createdTenantForTesting: string = "";

  beforeAll(async () => {
    const response = await tenantService.findMany({});
    tenantCount = response.data.length;
  });

  test("createTenant should create a new tenant", async () => {
    await mockAuthDataWithOverrides({
      permissions: ["platform.admin"],
    });

    const tenantData = {
      name: tenantForTestingName,
    };

    const response = await createTenant(tenantData);

    expect(response).toHaveProperty("data");
    expect(response.data).toHaveProperty("id");
    expect(response.data.name).toBe(tenantData.name);

    // Store for testing other operations
    createdTenantForTesting = response.data.id;
  });

  test("createTenant should throw error for duplicate tenant name", async () => {
    const tenantData = {
      name: tenantForTestingName,
    };

    await expect(createTenant(tenantData)).rejects.toThrow(
      "Tenant with this name already exists",
    );
  });

  test("createTenant should handle decision tree creation failure", async () => {
    // Mock the createDecisionTreeCustomer function to throw an error
    const { createDecisionTreeCustomer } = await import(
      "@/services/tenant/backend/utils/tenant.utils"
    );
    vi.mocked(createDecisionTreeCustomer).mockRejectedValueOnce(
      new Error("Decision tree service unavailable"),
    );

    const tenantData = {
      name: "Test Tenant for Decision Tree Failure",
    };

    await expect(createTenant(tenantData)).rejects.toThrow(
      "Error creating tenant",
    );

    // Restore the original implementation
    vi.mocked(createDecisionTreeCustomer).mockRestore();
  });

  test("listTenants should return a list of tenants", async () => {
    await mockAuthDataWithOverrides({
      permissions: ["platform:admin"],
    });

    const response = await listTenants({});

    expect(response).toHaveProperty("data");
    expect(Array.isArray(response.data)).toBe(true);
    expect(response.data.length).toBeGreaterThan(0);
    expect(response.data.length).toEqual(tenantCount + 1);

    const firstTenant = response.data[0];
    expect(firstTenant).toHaveProperty("id");
    expect(firstTenant).toHaveProperty("name");
  });

  test("listTenants should check for admin permissions", async () => {
    const mockAuthData = await mockAuthDataWithOverrides();

    await expect(listTenants({ userId: differentUserId })).rejects.toThrow(
      `Permission denied: user:${mockAuthData.userID} does not have permission for platform:admin`,
    );

    // Mock auth data to simulate admin permissions
    await mockAuthDataWithOverrides({
      userID: differentUserId,
      tenantId: createdTenantForTesting,
    });

    const response = await listTenants({ userId: differentUserId });
    expect(response).toHaveProperty("data");
    expect(Array.isArray(response.data)).toBe(true);
  });

  test("getTenantById should return tenant", async () => {
    await mockAuthDataWithOverrides({
      tenantId: createdTenantForTesting,
    });

    const response = await getTenantById({ id: createdTenantForTesting });
    expect(response).toHaveProperty("data");
    expect(response.data).toHaveProperty("id", createdTenantForTesting);
    expect(response.data).toHaveProperty("name", tenantForTestingName);
  });

  test("getTenantById should throw permission denied for different tenant", async () => {
    await expect(getTenantById({ id: differentTenantId })).rejects.toThrow(
      "You are not allowed to access this tenant",
    );
  });

  test("updateTenant should update tenant name", async () => {
    const updatedData = {
      id: createdTenantForTesting,
      name: "Updated Tenant Name",
    };

    const response = await updateTenant(updatedData);
    expect(response).toHaveProperty("data");
    expect(response.data).toHaveProperty("id", createdTenantForTesting);
    expect(response.data).toHaveProperty("name", updatedData.name);
  });

  test("updateTenant should throw error for too long tenant name", async () => {
    const updateData = {
      id: createdTenantForTesting,
      name: "A".repeat(256),
    };

    await expect(updateTenant(updateData)).rejects.toThrow(
      "Error updating tenant",
    );
  });

  test("updateTenant should throw permission denied for different tenant", async () => {
    const updateData = {
      id: differentTenantId,
      name: "Updated Name",
    };

    await expect(updateTenant(updateData)).rejects.toThrow(
      "You are not allowed to access this tenant",
    );
  });

  test("deleteTenant should properly delete a tenant", async () => {
    await deleteTenant({ id: createdTenantForTesting });
  });

  test("tenant count should be decremented after deletion", async () => {
    await mockAuthDataWithOverrides({
      permissions: ["platform:admin"],
    });

    const response = await listTenants({});
    expect(response.data.length).toEqual(tenantCount);
  });

  test("getTenantById should throw when tenant does not exist", async () => {
    await mockAuthDataWithOverrides({
      tenantId: createdTenantForTesting,
    });

    await expect(
      getTenantById({ id: createdTenantForTesting }),
    ).rejects.toThrow("Not found");
  });

  test("updateTenant should throw when tenant does not exist", async () => {
    const updateData = {
      id: createdTenantForTesting,
      name: "New Name",
    };

    await expect(updateTenant(updateData)).rejects.toThrow("Tenant not found");
  });

  test("deleteTenant should throw when tenant does not exist", async () => {
    await expect(deleteTenant({ id: createdTenantForTesting })).rejects.toThrow(
      "Tenant not found",
    );
  });
});
