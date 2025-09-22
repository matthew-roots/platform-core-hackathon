import { beforeAll, describe, expect, test, vi } from "vitest";
import {
  createOrganization,
  listOrganizations,
  getOrganizationById,
  updateOrganization,
  deleteOrganization,
} from "@/organization/organization.routes";
import { organizationService } from "@/organization/organization.service";

import { mockAuthDataWithOverrides } from "!tests/utils/mock-auth-data-with-overrides";

// Mock the createDecisionTreeCustomer function
vi.mock("./utils/organization.utils", async () => {
  const actual = await vi.importActual("./utils/organization.utils");
  return {
    ...actual,
    createDecisionTreeCustomer: vi.fn().mockResolvedValue({
      id: "mock-decision-tree-id",
      name: "Mock Customer",
    }),
  };
});

describe("Organization", () => {
  const differentOrganizationId = "11111111-1111-1111-1111-111111111111";
  const differentUserId = "22222222-2222-2222-2222-222222222222";
  const organizationForTestingName = "Test Organization";
  let organizationCount = 0;
  // Helper to store created organization ID for cleanup and testing
  let createdOrganizationForTesting: string = "";

  beforeAll(async () => {
    const response = await organizationService.findMany({});
    organizationCount = response.data.length;
  });

  test("createOrganization should create a new organization", async () => {
    await mockAuthDataWithOverrides({
      permissions: ["platform.admin"],
    });

    const organizationData = {
      name: organizationForTestingName,
    };

    const response = await createOrganization(organizationData);

    expect(response).toHaveProperty("data");
    expect(response.data).toHaveProperty("id");
    expect(response.data.name).toBe(organizationData.name);

    // Store for testing other operations
    createdOrganizationForTesting = response.data.id;
  });

  test("createOrganization should throw error for duplicate organization name", async () => {
    const organizationData = {
      name: organizationForTestingName,
    };

    await expect(createOrganization(organizationData)).rejects.toThrow(
      "Organization with this name already exists",
    );
  });

  test("createOrganization should handle decision tree creation failure", async () => {
    // Mock the createDecisionTreeCustomer function to throw an error
    const { createDecisionTreeCustomer } = await import(
      "./utils/organization.utils"
    );
    vi.mocked(createDecisionTreeCustomer).mockRejectedValueOnce(
      new Error("Decision tree service unavailable"),
    );

    const organizationData = {
      name: "Test Organization for Decision Tree Failure",
    };

    await expect(createOrganization(organizationData)).rejects.toThrow(
      "Error creating organization",
    );

    // Restore the original implementation
    vi.mocked(createDecisionTreeCustomer).mockRestore();
  });

  test("listOrganizations should return a list of organizations", async () => {
    await mockAuthDataWithOverrides({
      permissions: ["platform:admin"],
    });

    const response = await listOrganizations({});

    expect(response).toHaveProperty("data");
    expect(Array.isArray(response.data)).toBe(true);
    expect(response.data.length).toBeGreaterThan(0);
    expect(response.data.length).toEqual(organizationCount + 1);

    const firstOrganization = response.data[0];
    expect(firstOrganization).toHaveProperty("id");
    expect(firstOrganization).toHaveProperty("name");
  });

  test("listOrganizations should check for admin permissions", async () => {
    const mockAuthData = await mockAuthDataWithOverrides();

    await expect(
      listOrganizations({ userId: differentUserId }),
    ).rejects.toThrow(
      `Permission denied: user:${mockAuthData.userID} does not have permission for platform:admin`,
    );

    // Mock auth data to simulate admin permissions
    await mockAuthDataWithOverrides({
      userID: differentUserId,
      organizationId: createdOrganizationForTesting,
    });

    const response = await listOrganizations({ userId: differentUserId });
    expect(response).toHaveProperty("data");
    expect(Array.isArray(response.data)).toBe(true);
  });

  test("getOrganizationById should return organization", async () => {
    await mockAuthDataWithOverrides({
      organizationId: createdOrganizationForTesting,
    });

    const response = await getOrganizationById({
      id: createdOrganizationForTesting,
    });
    expect(response).toHaveProperty("data");
    expect(response.data).toHaveProperty("id", createdOrganizationForTesting);
    expect(response.data).toHaveProperty("name", organizationForTestingName);
  });

  test("getOrganizationById should throw permission denied for different organization", async () => {
    await expect(
      getOrganizationById({ id: differentOrganizationId }),
    ).rejects.toThrow("You are not allowed to access this organization");
  });

  test("updateOrganization should update organization name", async () => {
    const updatedData = {
      id: createdOrganizationForTesting,
      name: "Updated Organization Name",
    };

    const response = await updateOrganization(updatedData);
    expect(response).toHaveProperty("data");
    expect(response.data).toHaveProperty("id", createdOrganizationForTesting);
    expect(response.data).toHaveProperty("name", updatedData.name);
  });

  test("updateOrganization should throw error for too long organization name", async () => {
    const updateData = {
      id: createdOrganizationForTesting,
      name: "A".repeat(256),
    };

    await expect(updateOrganization(updateData)).rejects.toThrow(
      "Error updating organization",
    );
  });

  test("updateOrganization should throw permission denied for different organization", async () => {
    const updateData = {
      id: differentOrganizationId,
      name: "Updated Name",
    };

    await expect(updateOrganization(updateData)).rejects.toThrow(
      "You are not allowed to access this organization",
    );
  });

  test("deleteOrganization should properly delete a organization", async () => {
    await deleteOrganization({ id: createdOrganizationForTesting });
  });

  test("organization count should be decremented after deletion", async () => {
    await mockAuthDataWithOverrides({
      permissions: ["platform:admin"],
    });

    const response = await listOrganizations({});
    expect(response.data.length).toEqual(organizationCount);
  });

  test("getOrganizationById should throw when organization does not exist", async () => {
    await mockAuthDataWithOverrides({
      organizationId: createdOrganizationForTesting,
    });

    await expect(
      getOrganizationById({ id: createdOrganizationForTesting }),
    ).rejects.toThrow("Not found");
  });

  test("updateOrganization should throw when organization does not exist", async () => {
    const updateData = {
      id: createdOrganizationForTesting,
      name: "New Name",
    };

    await expect(updateOrganization(updateData)).rejects.toThrow(
      "Organization not found",
    );
  });

  test("deleteOrganization should throw when organization does not exist", async () => {
    await expect(
      deleteOrganization({ id: createdOrganizationForTesting }),
    ).rejects.toThrow("Organization not found");
  });
});
