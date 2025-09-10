import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import crypto from "crypto";
import { VariableEncryption } from "../utils/azure-encryption.utils";

// Mock Encore modules
vi.mock("encore.dev/config", () => ({
  secret: vi.fn((name: string) => () => {
    const secrets: Record<string, string> = {
      SECRETSVC_ENCRYPTION_ALGORITHM: "aes-256-gcm",
      SECRETSVC_LOCAL_MOCK_KEY:
        "mock-encryption-key-for-development-only-32bytes-long",
    };
    return secrets[name] || "";
  }),
}));

vi.mock("encore.dev", () => ({
  appMeta: vi.fn(() => ({
    environment: {
      type: "development",
      cloud: "local",
    },
  })),
}));

vi.mock("encore.dev/log", () => ({
  default: {
    debug: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  },
}));

vi.mock("encore.dev/api", () => ({
  APIError: {
    internal: vi.fn(
      (message: string, cause?: Error) =>
        new Error(`${message}: ${cause?.message || ""}`),
    ),
  },
}));

describe("VariableEncryption", () => {
  const testOrgId = "test-org-12345";
  const testPlaintext = "my-secret-password-123";
  const testPlaintextLong =
    "This is a much longer test string that contains multiple words, special characters (!@#$%^&*), and numbers (123456789) to ensure our encryption handles various data sizes properly.";
  const testPlaintextEmpty = "";
  const testPlaintextUnicode = "测试中文 🚀 émojis & spëcial chars";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("encryptValue", () => {
    it("should encrypt a string value successfully", async () => {
      const result = await VariableEncryption.encryptValue(
        testPlaintext,
        testOrgId,
      );

      expect(result).toBeDefined();
      expect(result.encryptedValue).toBeDefined();
      expect(result.nonce).toBeDefined();
      expect(typeof result.encryptedValue).toBe("string");
      expect(typeof result.nonce).toBe("string");
      expect(result.encryptedValue.length).toBeGreaterThan(0);
      expect(result.nonce.length).toBe(32); // 16 bytes * 2 (hex encoding)
    });

    it("should generate different encrypted values for the same plaintext", async () => {
      const result1 = await VariableEncryption.encryptValue(
        testPlaintext,
        testOrgId,
      );
      const result2 = await VariableEncryption.encryptValue(
        testPlaintext,
        testOrgId,
      );

      // Should have different nonces (IVs) and therefore different encrypted values
      expect(result1.nonce).not.toBe(result2.nonce);
      expect(result1.encryptedValue).not.toBe(result2.encryptedValue);
    });

    it("should generate different encrypted values for different organizations", async () => {
      const org1Result = await VariableEncryption.encryptValue(
        testPlaintext,
        "org-1",
      );
      const org2Result = await VariableEncryption.encryptValue(
        testPlaintext,
        "org-2",
      );

      // Different orgs should use different keys, resulting in different encrypted values
      expect(org1Result.encryptedValue).not.toBe(org2Result.encryptedValue);
    });

    it("should handle empty strings", async () => {
      const result = await VariableEncryption.encryptValue(
        testPlaintextEmpty,
        testOrgId,
      );

      expect(result).toBeDefined();
      expect(result.encryptedValue).toBeDefined();
      expect(result.nonce).toBeDefined();
    });

    it("should handle long strings", async () => {
      const result = await VariableEncryption.encryptValue(
        testPlaintextLong,
        testOrgId,
      );

      expect(result).toBeDefined();
      expect(result.encryptedValue).toBeDefined();
      expect(result.nonce).toBeDefined();
      expect(result.encryptedValue.length).toBeGreaterThan(
        testPlaintextLong.length,
      );
    });

    it("should handle unicode characters", async () => {
      const result = await VariableEncryption.encryptValue(
        testPlaintextUnicode,
        testOrgId,
      );

      expect(result).toBeDefined();
      expect(result.encryptedValue).toBeDefined();
      expect(result.nonce).toBeDefined();
    });

    it("should handle empty orgId (used as salt in key derivation)", async () => {
      const result = await VariableEncryption.encryptValue(testPlaintext, "");

      expect(result).toBeDefined();
      expect(result.encryptedValue).toBeDefined();
      expect(result.nonce).toBeDefined();

      // Should still be able to decrypt with the same empty orgId
      const decrypted = await VariableEncryption.decryptValue(
        result.encryptedValue,
        result.nonce,
        "",
      );
      expect(decrypted).toBe(testPlaintext);
    });
  });

  describe("decryptValue", () => {
    it("should decrypt a value that was previously encrypted", async () => {
      // First encrypt a value
      const encrypted = await VariableEncryption.encryptValue(
        testPlaintext,
        testOrgId,
      );

      // Then decrypt it
      const decrypted = await VariableEncryption.decryptValue(
        encrypted.encryptedValue,
        encrypted.nonce,
        testOrgId,
      );

      expect(decrypted).toBe(testPlaintext);
    });

    it("should decrypt empty strings correctly", async () => {
      const encrypted = await VariableEncryption.encryptValue(
        testPlaintextEmpty,
        testOrgId,
      );
      const decrypted = await VariableEncryption.decryptValue(
        encrypted.encryptedValue,
        encrypted.nonce,
        testOrgId,
      );

      expect(decrypted).toBe(testPlaintextEmpty);
    });

    it("should decrypt long strings correctly", async () => {
      const encrypted = await VariableEncryption.encryptValue(
        testPlaintextLong,
        testOrgId,
      );
      const decrypted = await VariableEncryption.decryptValue(
        encrypted.encryptedValue,
        encrypted.nonce,
        testOrgId,
      );

      expect(decrypted).toBe(testPlaintextLong);
    });

    it("should decrypt unicode characters correctly", async () => {
      const encrypted = await VariableEncryption.encryptValue(
        testPlaintextUnicode,
        testOrgId,
      );
      const decrypted = await VariableEncryption.decryptValue(
        encrypted.encryptedValue,
        encrypted.nonce,
        testOrgId,
      );

      expect(decrypted).toBe(testPlaintextUnicode);
    });

    it("should fail to decrypt with wrong organization ID", async () => {
      const encrypted = await VariableEncryption.encryptValue(
        testPlaintext,
        testOrgId,
      );

      await expect(
        VariableEncryption.decryptValue(
          encrypted.encryptedValue,
          encrypted.nonce,
          "wrong-org-id",
        ),
      ).rejects.toThrow();
    });

    it("should fail to decrypt with corrupted encrypted value", async () => {
      const encrypted = await VariableEncryption.encryptValue(
        testPlaintext,
        testOrgId,
      );
      const corruptedValue = encrypted.encryptedValue.substring(0, -2) + "xx";

      await expect(
        VariableEncryption.decryptValue(
          corruptedValue,
          encrypted.nonce,
          testOrgId,
        ),
      ).rejects.toThrow();
    });

    it("should fail to decrypt with wrong nonce", async () => {
      const encrypted = await VariableEncryption.encryptValue(
        testPlaintext,
        testOrgId,
      );
      const wrongNonce = crypto.randomBytes(16).toString("hex");

      await expect(
        VariableEncryption.decryptValue(
          encrypted.encryptedValue,
          wrongNonce,
          testOrgId,
        ),
      ).rejects.toThrow();
    });

    it("should fail to decrypt with invalid nonce format", async () => {
      const encrypted = await VariableEncryption.encryptValue(
        testPlaintext,
        testOrgId,
      );

      await expect(
        VariableEncryption.decryptValue(
          encrypted.encryptedValue,
          "invalid-nonce",
          testOrgId,
        ),
      ).rejects.toThrow();
    });

    it("should fail to decrypt with invalid encrypted value format", async () => {
      await expect(
        VariableEncryption.decryptValue(
          "invalid-encrypted-value",
          crypto.randomBytes(16).toString("hex"),
          testOrgId,
        ),
      ).rejects.toThrow();
    });
  });

  describe("roundtrip encryption/decryption", () => {
    const testCases = [
      { name: "simple password", value: "password123" },
      { name: "empty string", value: "" },
      { name: "special characters", value: "!@#$%^&*()_+-=[]{}|;':\",./<>?" },
      { name: "numbers", value: "1234567890" },
      { name: "unicode characters", value: "Hello 世界 🌍 emoji test" },
      { name: "long string", value: "A".repeat(1000) },
      { name: "mixed content", value: "User123!@# 测试 🚀" },
      { name: "newlines and tabs", value: "line1\nline2\tindented" },
      {
        name: "JSON string",
        value: '{"key": "value", "number": 42, "nested": {"inner": true}}',
      },
      { name: "SQL injection attempt", value: "'; DROP TABLE users; --" },
    ];

    testCases.forEach(({ name, value }) => {
      it(`should maintain data integrity for ${name}`, async () => {
        const encrypted = await VariableEncryption.encryptValue(
          value,
          testOrgId,
        );
        const decrypted = await VariableEncryption.decryptValue(
          encrypted.encryptedValue,
          encrypted.nonce,
          testOrgId,
        );

        expect(decrypted).toBe(value);
        expect(decrypted.length).toBe(value.length);
      });
    });

    it("should maintain data integrity across multiple organizations", async () => {
      const organizations = ["org-1", "org-2", "org-3"];
      const testValue = "shared-secret-value";

      for (const orgId of organizations) {
        const encrypted = await VariableEncryption.encryptValue(
          testValue,
          orgId,
        );
        const decrypted = await VariableEncryption.decryptValue(
          encrypted.encryptedValue,
          encrypted.nonce,
          orgId,
        );

        expect(decrypted).toBe(testValue);
      }
    });

    it("should handle concurrent encryption/decryption operations", async () => {
      const operations = Array.from({ length: 10 }, (_, i) =>
        VariableEncryption.encryptValue(`test-value-${i}`, `org-${i}`).then(
          (encrypted) =>
            VariableEncryption.decryptValue(
              encrypted.encryptedValue,
              encrypted.nonce,
              `org-${i}`,
            ).then((decrypted) => ({ original: `test-value-${i}`, decrypted })),
        ),
      );

      const results = await Promise.all(operations);

      results.forEach(({ original, decrypted }) => {
        expect(decrypted).toBe(original);
      });
    });
  });

  describe("validateConfiguration", () => {
    it("should validate correct algorithm configuration", () => {
      const isValid = VariableEncryption.validateConfiguration();
      expect(isValid).toBe(true);
    });
  });

  describe("generateOrgEncryptionKey", () => {
    it("should generate a valid encryption key", () => {
      const key = VariableEncryption.generateOrgEncryptionKey();

      expect(typeof key).toBe("string");
      expect(key.length).toBe(64); // 32 bytes * 2 (hex encoding)
      expect(/^[0-9a-f]+$/i.test(key)).toBe(true); // Valid hex string
    });

    it("should generate unique keys", () => {
      const key1 = VariableEncryption.generateOrgEncryptionKey();
      const key2 = VariableEncryption.generateOrgEncryptionKey();

      expect(key1).not.toBe(key2);
    });
  });

  describe("error handling", () => {
    it("should provide meaningful error messages", async () => {
      try {
        await VariableEncryption.decryptValue("invalid", "invalid", testOrgId);
        expect.fail("Should have thrown an error");
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBeTruthy();
      }
    });
  });
});
