import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as crypto from "crypto";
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
      const result = await VariableEncryption.encryptValue(testPlaintext);

      expect(result).toBeDefined();
      expect(result.encryptedValue).toBeDefined();
      expect(result.nonce).toBeDefined();
      expect(typeof result.encryptedValue).toBe("string");
      expect(typeof result.nonce).toBe("string");
      expect(result.encryptedValue.length).toBeGreaterThan(0);
      expect(result.nonce.length).toBe(32); // 16 bytes * 2 (hex encoding)
    });

    it("should generate different encrypted values for the same plaintext", async () => {
      const result1 = await VariableEncryption.encryptValue(testPlaintext);
      const result2 = await VariableEncryption.encryptValue(testPlaintext);

      // Should have different nonces (IVs) and therefore different encrypted values
      expect(result1.nonce).not.toBe(result2.nonce);
      expect(result1.encryptedValue).not.toBe(result2.encryptedValue);
    });

    it("should handle empty strings", async () => {
      const result = await VariableEncryption.encryptValue(testPlaintextEmpty);

      expect(result).toBeDefined();
      expect(result.encryptedValue).toBeDefined();
      expect(result.nonce).toBeDefined();
    });

    it("should handle long strings", async () => {
      const result = await VariableEncryption.encryptValue(testPlaintextLong);

      expect(result).toBeDefined();
      expect(result.encryptedValue).toBeDefined();
      expect(result.nonce).toBeDefined();
      expect(result.encryptedValue.length).toBeGreaterThan(
        testPlaintextLong.length,
      );
    });

    it("should handle unicode characters", async () => {
      const result =
        await VariableEncryption.encryptValue(testPlaintextUnicode);

      expect(result).toBeDefined();
      expect(result.encryptedValue).toBeDefined();
      expect(result.nonce).toBeDefined();
    });
  });

  describe("decryptValue", () => {
    it("should decrypt a value that was previously encrypted", async () => {
      // First encrypt a value
      const encrypted = await VariableEncryption.encryptValue(testPlaintext);

      // Then decrypt it
      const decrypted = await VariableEncryption.decryptValue(
        encrypted.encryptedValue,
        encrypted.nonce,
      );

      expect(decrypted).toBe(testPlaintext);
    });

    it("should decrypt empty strings correctly", async () => {
      const encrypted =
        await VariableEncryption.encryptValue(testPlaintextEmpty);
      const decrypted = await VariableEncryption.decryptValue(
        encrypted.encryptedValue,
        encrypted.nonce,
      );

      expect(decrypted).toBe(testPlaintextEmpty);
    });

    it("should decrypt long strings correctly", async () => {
      const encrypted =
        await VariableEncryption.encryptValue(testPlaintextLong);
      const decrypted = await VariableEncryption.decryptValue(
        encrypted.encryptedValue,
        encrypted.nonce,
      );

      expect(decrypted).toBe(testPlaintextLong);
    });

    it("should decrypt unicode characters correctly", async () => {
      const encrypted =
        await VariableEncryption.encryptValue(testPlaintextUnicode);
      const decrypted = await VariableEncryption.decryptValue(
        encrypted.encryptedValue,
        encrypted.nonce,
      );

      expect(decrypted).toBe(testPlaintextUnicode);
    });

    it("should fail to decrypt with corrupted encrypted value", async () => {
      const encrypted = await VariableEncryption.encryptValue(testPlaintext);
      const corruptedValue = encrypted.encryptedValue.substring(0, -2) + "xx";

      await expect(
        VariableEncryption.decryptValue(corruptedValue, encrypted.nonce),
      ).rejects.toThrow();
    });

    it("should fail to decrypt with wrong nonce", async () => {
      const encrypted = await VariableEncryption.encryptValue(testPlaintext);
      const wrongNonce = crypto.randomBytes(16).toString("hex");

      await expect(
        VariableEncryption.decryptValue(encrypted.encryptedValue, wrongNonce),
      ).rejects.toThrow();
    });

    it("should fail to decrypt with invalid nonce format", async () => {
      const encrypted = await VariableEncryption.encryptValue(testPlaintext);

      await expect(
        VariableEncryption.decryptValue(
          encrypted.encryptedValue,
          "invalid-nonce",
        ),
      ).rejects.toThrow();
    });

    it("should fail to decrypt with invalid encrypted value format", async () => {
      await expect(
        VariableEncryption.decryptValue(
          "invalid-encrypted-value",
          crypto.randomBytes(16).toString("hex"),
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
        const encrypted = await VariableEncryption.encryptValue(value);
        const decrypted = await VariableEncryption.decryptValue(
          encrypted.encryptedValue,
          encrypted.nonce,
        );

        expect(decrypted).toBe(value);
        expect(decrypted.length).toBe(value.length);
      });
    });
  });

  describe("validateConfiguration", () => {
    it("should validate correct algorithm configuration", () => {
      const isValid = VariableEncryption.validateConfiguration();
      expect(isValid).toBe(true);
    });
  });

  describe("error handling", () => {
    it("should provide meaningful error messages", async () => {
      try {
        await VariableEncryption.decryptValue("invalid", "invalid");
        expect.fail("Should have thrown an error");
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBeTruthy();
      }
    });
  });
});
