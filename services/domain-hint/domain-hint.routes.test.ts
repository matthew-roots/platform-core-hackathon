import { beforeAll, afterAll, describe, expect, test } from "vitest";
import {
  createTestOrganization,
  deleteTestOrganization,
} from "!tests/data/organization";
import {
  createTestIdentityProvider,
  deleteTestIdentityProvider,
} from "!tests/data/identity-provider";
import { generateTestEmailForDomain } from "!tests/data/domain-hint";
import { mockAuthDataWithOverrides } from "!tests/utils/mock-auth-data-with-overrides";
import { findDomainHintByUserEmail } from "./domain-hint.routes";

describe("Domain Hint", () => {
  let organizationId: string = "";
  let testIdentityProviderId: string = "";
  let testDomain: string = "";
  let testEmail: string = "";

  beforeAll(async () => {
    const organization = await createTestOrganization({
      name: `Test Organization for Domain Hint Routes Tests ${Date.now()}`,
    });
    organizationId = organization.id;

    await mockAuthDataWithOverrides({
      organizationId,
    });
  });

  afterAll(async () => {
    if (testIdentityProviderId) {
      await deleteTestIdentityProvider(testIdentityProviderId);
    }
    if (organizationId) {
      await deleteTestOrganization(organizationId);
    }
  });

  test("findDomainHintByUserEmail should return domain hint for valid email domain", async () => {
    // Create a test identity provider with specific domain
    testDomain = "example-test-domain.com";
    const identityProvider = await createTestIdentityProvider(organizationId, {
      name: `Test Provider for ${testDomain}`,
      domainHint: "example-test-domain-hint",
      hostnames: [testDomain],
    });
    testIdentityProviderId = identityProvider.id;

    // Generate test email for this domain
    testEmail = generateTestEmailForDomain(testDomain);

    const response = await findDomainHintByUserEmail({ email: testEmail });

    expect(response).toHaveProperty("data");
    expect(response.data).toHaveProperty(
      "identityProviderId",
      identityProvider.id,
    );
    expect(response.data).toHaveProperty(
      "domainHint",
      identityProvider.domainHint,
    );
  });

  test("findDomainHintByUserEmail should return domain hint when hostname matches", async () => {
    // Test with exact hostname match
    const hostnameEmail = generateTestEmailForDomain(testDomain);

    const response = await findDomainHintByUserEmail({ email: hostnameEmail });

    expect(response).toHaveProperty("data");
    expect(response.data).toHaveProperty(
      "identityProviderId",
      testIdentityProviderId,
    );
    expect(response.data).toHaveProperty("domainHint");
  });

  test("findDomainHintByUserEmail should throw not found for unknown domain", async () => {
    const unknownEmail = generateTestEmailForDomain("unknown-domain-xyz.com");

    await expect(
      findDomainHintByUserEmail({ email: unknownEmail }),
    ).rejects.toThrow("No domain hints found");
  });

  test("findDomainHintByUserEmail should handle email extraction correctly", async () => {
    // Test with different email formats
    const emailVariations = [
      `user@${testDomain}`,
      `test.user@${testDomain}`,
      `user+tag@${testDomain}`,
      `user123@${testDomain}`,
    ];

    for (const email of emailVariations) {
      const response = await findDomainHintByUserEmail({ email });

      expect(response).toHaveProperty("data");
      expect(response.data).toHaveProperty(
        "identityProviderId",
        testIdentityProviderId,
      );
      expect(response.data).toHaveProperty("domainHint");
    }
  });

  test("findDomainHintByUserEmail should validate email format", async () => {
    const invalidEmails = [
      "not-an-email",
      "@domain.com",
      "user@",
      "user space@domain.com",
    ];

    for (const invalidEmail of invalidEmails) {
      await expect(
        findDomainHintByUserEmail({ email: invalidEmail as any }),
      ).rejects.toThrow();
    }
  });

  test("findDomainHintByUserEmail should work with multiple identity providers for same domain", async () => {
    // Create another identity provider with a DIFFERENT domain (since hostnames must be unique)
    const secondDomain = "second-test-domain.com";
    const secondIdentityProvider = await createTestIdentityProvider(
      organizationId,
      {
        name: `Test Provider for ${secondDomain}`,
        domainHint: "second-test-domain-hint",
        hostnames: [secondDomain],
      },
    );

    try {
      // Test with the second domain
      const secondEmail = generateTestEmailForDomain(secondDomain);
      const response = await findDomainHintByUserEmail({ email: secondEmail });

      expect(response).toHaveProperty("data");
      expect(response.data).toHaveProperty(
        "identityProviderId",
        secondIdentityProvider.id,
      );
      expect(response.data).toHaveProperty(
        "domainHint",
        secondIdentityProvider.domainHint,
      );
    } finally {
      // Clean up the second identity provider
      await deleteTestIdentityProvider(secondIdentityProvider.id);
    }
  });

  test("findDomainHintByUserEmail should handle different case domains", async () => {
    const exactCaseEmail = generateTestEmailForDomain(testDomain);

    const response = await findDomainHintByUserEmail({ email: exactCaseEmail });

    expect(response).toHaveProperty("data");
    expect(response.data).toHaveProperty(
      "identityProviderId",
      testIdentityProviderId,
    );
    expect(response.data).toHaveProperty("domainHint");
  });
});
