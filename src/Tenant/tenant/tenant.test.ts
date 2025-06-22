import { describe, expect, test } from "vitest";
import { createTenant, listTenants } from "@/Tenant/tenant/routes";
import { getAuthDataOrThrow } from "@/_shared/utils";

describe("Tenant", () => {
  test("createTenant should create a new tenant", async () => {
    const tenantData = {
      name: "Test Tenant",
    };

    const response = await createTenant(tenantData);

    expect(response).toHaveProperty("data");
    expect(response.data).toHaveProperty("id");
    expect(response.data.name).toBe(tenantData.name);
  });

  // should reject name with 0 length
  test("createTenant should reject tenant with empty name", async () => {
    const tenantData = {
      name: "",
    };

    try {
      await createTenant(tenantData);
    } catch (e) {
      const error = e as Error;
      expect(error).toHaveProperty("message");
      expect(error.message).toContain("Tenant name cannot be empty");
    }
  });

  test("listTenants should return a list of tenants", async () => {
    const authData = getAuthDataOrThrow();
    const response = await listTenants({}); //userId: authData.userID

    expect(response).toHaveProperty("data");
    expect(Array.isArray(response.data)).toBe(true);
    expect(response.data.length).toBeGreaterThan(0);

    const firstTenant = response.data[0];
    expect(firstTenant).toHaveProperty("id");
    expect(firstTenant).toHaveProperty("name");
  });
});
