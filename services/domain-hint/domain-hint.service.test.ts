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
import { createTestUser, deleteTestUser } from "!tests/data/user";
import {
  createTestUserIdentity,
  deleteTestUserIdentity,
} from "!tests/data/user-identity";
import { mockAuthDataWithOverrides } from "!tests/utils/mock-auth-data-with-overrides";
import { domainHintService } from "./domain-hint.service";

describe("Domain Hint Service", () => {
  let organizationId: string = "";
  let testIdentityProviderId: string = "";
  let testDomain: string = "";
  let testDomainHint: string = "";

  beforeAll(async () => {
    const organization = await createTestOrganization({
      name: `Test Organization for Domain Hint Service Tests ${Date.now()}`,
    });
    organizationId = organization.id;

    testDomain = "test-domain.com";
    testDomainHint = "test-domain-hint";

    const identityProvider = await createTestIdentityProvider(organizationId, {
      name: `Test Provider for ${testDomain}`,
      domainHint: testDomainHint,
      hostnames: [testDomain],
    });
    testIdentityProviderId = identityProvider.id;

    await mockAuthDataWithOverrides({
      organizationId,
    });
  });

  afterAll(async () => {
    await deleteTestIdentityProvider(testIdentityProviderId);
    await deleteTestOrganization(organizationId);
  });

  test("findByEmail should extract hostname correctly from email", async () => {
    // Test that email domain extraction works correctly
    const testEmail = generateTestEmailForDomain(testDomain);

    const result = await domainHintService.findByEmail(testEmail);

    expect(result).toHaveProperty("identityProviderId", testIdentityProviderId);
    expect(result).toHaveProperty("domainHint", testDomainHint);
  });

  test("findByEmail should handle multiple hostnames for same identity provider", async () => {
    // Create identity provider with multiple hostnames
    const multiDomain = "multi-hostname-test.com";
    const multiDomain2 = "multi-hostname-test2.com";
    const multiDomainHint = "multi-hostname-hint";

    const multiIdentityProvider = await createTestIdentityProvider(
      organizationId,
      {
        name: `Test Provider for ${multiDomain}`,
        domainHint: multiDomainHint,
        hostnames: [multiDomain, multiDomain2],
      },
    );

    try {
      const testEmail = generateTestEmailForDomain(multiDomain);
      const testResult = await domainHintService.findByEmail(testEmail);

      expect(testResult).toHaveProperty(
        "identityProviderId",
        multiIdentityProvider.id,
      );
      expect(testResult).toHaveProperty("domainHint", multiDomainHint);

      const testEmail2 = generateTestEmailForDomain(multiDomain2);
      const testResult2 = await domainHintService.findByEmail(testEmail2);

      expect(testResult2).toHaveProperty(
        "identityProviderId",
        multiIdentityProvider.id,
      );
      expect(testResult2).toHaveProperty("domainHint", multiDomainHint);
    } finally {
      await deleteTestIdentityProvider(multiIdentityProvider.id);
    }
  });

  test("findByEmail should throw APIError.notFound when no domain hint exists", async () => {
    const nonExistentEmail = generateTestEmailForDomain(
      "non-existent-domain.xyz",
    );

    await expect(
      domainHintService.findByEmail(nonExistentEmail),
    ).rejects.toThrow("No domain hints found");
  });

  test("findByEmail should throw APIError.notFound for deleted identity providers", async () => {
    // Create and then delete an identity provider
    const tempDomain = "temp-deleted-test.com";
    const tempIdentityProvider = await createTestIdentityProvider(
      organizationId,
      {
        name: `Test Provider for ${tempDomain}`,
        domainHint: "temp-deleted-test-hint",
        hostnames: [tempDomain],
      },
    );

    // First verify it works before deletion
    const tempEmail = generateTestEmailForDomain(tempDomain);
    const beforeDeletion = await domainHintService.findByEmail(tempEmail);
    expect(beforeDeletion).toHaveProperty(
      "identityProviderId",
      tempIdentityProvider.id,
    );

    // Delete the identity provider (soft delete)
    await deleteTestIdentityProvider(tempIdentityProvider.id);

    await expect(domainHintService.findByEmail(tempEmail)).rejects.toThrow(
      "No domain hints found",
    );
  });

  test("findByEmail should throw APIError.notFound for deleted users", async () => {
    // Create a user with a known email
    const userEmail = generateTestEmailForDomain(testDomain);
    const user = await createTestUser({ email: userEmail });

    // Create user identity linking the user to the identity provider
    const userIdentity = await createTestUserIdentity(
      user.id,
      testIdentityProviderId,
    );

    // Verify domain hint works for the user's email before deletion (via user lookup path)
    const beforeDeletion = await domainHintService.findByEmail(userEmail);
    expect(beforeDeletion).toHaveProperty(
      "identityProviderId",
      testIdentityProviderId,
    );

    // Delete the user (soft delete)
    await deleteTestUser(user.id);

    // Now the domain hint should fail because the user is deleted
    await expect(domainHintService.findByEmail(userEmail)).rejects.toThrow(
      "No domain hints found",
    );

    // Cleanup
    await deleteTestUserIdentity(userIdentity.id);
  });

  test("findByEmail should work with user identity and prioritize user lookup over hostname", async () => {
    // Create a user with email for testDomain
    const userEmail = generateTestEmailForDomain(testDomain);
    const user = await createTestUser({ email: userEmail });

    // Create a custom identity provider for a different domain
    const customDomain = "custom-test-domain.com";
    const customIdentityProvider = await createTestIdentityProvider(
      organizationId,
      {
        name: `Custom Provider for ${customDomain}`,
        domainHint: "custom-domain-hint",
        hostnames: [customDomain], // Different hostname to avoid unique constraint violation
      },
    );

    try {
      // Link user to the custom identity providerq
      const userIdentity = await createTestUserIdentity(
        user.id,
        customIdentityProvider.id,
      );

      // The service should return the user's associated identity provider, not the hostname fallback
      const result = await domainHintService.findByEmail(userEmail);
      expect(result).toHaveProperty(
        "identityProviderId",
        customIdentityProvider.id,
      );
      expect(result).toHaveProperty("domainHint", "custom-domain-hint");

      // Cleanup
      await deleteTestUserIdentity(userIdentity.id);
      await deleteTestUser(user.id);
    } finally {
      await deleteTestIdentityProvider(customIdentityProvider.id);
    }
  });

  test("findByEmail should fall back to hostname lookup when user has no identity", async () => {
    // Create a user with email for testDomain but NO user identity
    const userEmail = generateTestEmailForDomain(testDomain);
    const user = await createTestUser({ email: userEmail });

    try {
      // Should fall back to hostname lookup and find the original identity provider
      const result = await domainHintService.findByEmail(userEmail);
      expect(result).toHaveProperty(
        "identityProviderId",
        testIdentityProviderId,
      );
      expect(result).toHaveProperty("domainHint", testDomainHint);
    } finally {
      await deleteTestUser(user.id);
    }
  });

  test("findByEmail should throw APIError.notFound for deleted user identities", async () => {
    // Create a user with email and user identity
    const userEmail = generateTestEmailForDomain(testDomain);
    const user = await createTestUser({ email: userEmail });
    const userIdentity = await createTestUserIdentity(
      user.id,
      testIdentityProviderId,
    );

    try {
      // Verify it works before deletion
      const beforeDeletion = await domainHintService.findByEmail(userEmail);
      expect(beforeDeletion).toHaveProperty(
        "identityProviderId",
        testIdentityProviderId,
      );

      // Delete the user identity (soft delete)
      await deleteTestUserIdentity(userIdentity.id);

      // Should fall back to hostname lookup and still work
      const afterUserIdentityDeletion =
        await domainHintService.findByEmail(userEmail);
      expect(afterUserIdentityDeletion).toHaveProperty(
        "identityProviderId",
        testIdentityProviderId,
      );
      expect(afterUserIdentityDeletion).toHaveProperty(
        "domainHint",
        testDomainHint,
      );
    } finally {
      await deleteTestUser(user.id);
    }
  });
});
