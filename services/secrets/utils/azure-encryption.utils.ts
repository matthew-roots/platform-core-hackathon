import crypto from "crypto";
import { secret } from "encore.dev/config";
import { appMeta } from "encore.dev";
import log from "encore.dev/log";
import { APIError } from "encore.dev/api";

// Encore secrets for encryption configuration
const encryptionAlgorithm = secret("SECRETSVC_ENCRYPTION_ALGORITHM"); // AES-256-GCM
const localMockEncryptionKey = secret("SECRETSVC_LOCAL_MOCK_KEY"); // For local development
const orgEncryptionKey = secret("SECRETSVC_ORG_ENCRYPTION_KEY"); // Production encryption key

export class VariableEncryption {
  private static readonly ALGORITHM = "aes-256-gcm";
  private static readonly KEY_LENGTH = 32; // 256 bits
  private static readonly IV_LENGTH = 16; // 128 bits for GCM
  private static readonly TAG_LENGTH = 16; // 128 bits for auth tag

  /**
   * Encrypt a variable value using the service encryption key
   */
  static async encryptValue(
    value: string,
  ): Promise<{ encryptedValue: string; nonce: string }> {
    try {
      const key = await this.getEncryptionKey();
      const iv = crypto.randomBytes(this.IV_LENGTH);

      const cipher = crypto.createCipheriv(this.ALGORITHM, key, iv);

      let encrypted = cipher.update(value, "utf8", "hex");
      encrypted += cipher.final("hex");

      const authTag = cipher.getAuthTag();

      // Combine IV + AuthTag + Encrypted data
      const encryptedValue =
        iv.toString("hex") + authTag.toString("hex") + encrypted;

      log.debug("Variable encrypted successfully", {
        valueLength: value.length,
        encryptedLength: encryptedValue.length,
      });

      return {
        encryptedValue,
        nonce: iv.toString("hex"),
      };
    } catch (error) {
      const e = error as Error;
      log.error("Failed to encrypt variable", { error: e.message });
      throw APIError.internal("Encryption failed", e);
    }
  }

  /**
   * Decrypt a variable value using the service encryption key
   */
  static async decryptValue(
    encryptedValue: string,
    nonce: string,
  ): Promise<string> {
    try {
      const key = await this.getEncryptionKey();

      // Extract IV, AuthTag, and encrypted data
      const iv = Buffer.from(nonce, "hex");
      const authTag = Buffer.from(
        encryptedValue.substring(
          this.IV_LENGTH * 2,
          (this.IV_LENGTH + this.TAG_LENGTH) * 2,
        ),
        "hex",
      );
      const encrypted = encryptedValue.substring(
        (this.IV_LENGTH + this.TAG_LENGTH) * 2,
      );

      const decipher = crypto.createDecipheriv(this.ALGORITHM, key, iv);
      decipher.setAuthTag(authTag);

      let decrypted = decipher.update(encrypted, "hex", "utf8");
      decrypted += decipher.final("utf8");

      log.debug("Variable decrypted successfully", {
        encryptedLength: encryptedValue.length,
      });

      return decrypted;
    } catch (error) {
      const e = error as Error;
      log.error("Failed to decrypt variable", { error: e.message });
      throw APIError.internal("Decryption failed", e);
    }
  }

  /**
   * Get service encryption key
   * In production: from SECRETSVC_ORG_ENCRYPTION_KEY environment variable
   * In local development: from SECRETSVC_LOCAL_MOCK_KEY in secrets.local.cue
   */
  private static async getEncryptionKey(): Promise<Buffer> {
    try {
      // Check if we're in local development mode
      const environment = appMeta().environment;
      const isLocalMode =
        environment.type === "development" && environment.cloud === "local";

      if (isLocalMode) {
        // Use mock encryption key from secrets.local.cue
        const mockKey = localMockEncryptionKey();
        if (!mockKey) {
          throw new Error(
            "SECRETSVC_LOCAL_MOCK_KEY not configured in secrets.local.cue",
          );
        }

        // Ensure the key is the correct length for AES-256
        if (mockKey.length < this.KEY_LENGTH) {
          // Pad the key to 32 bytes if it's shorter
          const paddedKey = Buffer.alloc(this.KEY_LENGTH);
          Buffer.from(mockKey, "utf8").copy(paddedKey);
          return paddedKey;
        }

        // Truncate if longer than needed
        return Buffer.from(mockKey.substring(0, this.KEY_LENGTH), "utf8");
      }

      // Production: Get from environment variable
      const prodKey = orgEncryptionKey();
      if (!prodKey) {
        throw new Error("SECRETSVC_ORG_ENCRYPTION_KEY not configured");
      }

      // Convert hex string to buffer if needed, or handle as base64/utf8
      try {
        // Try as hex first
        const keyBuffer = Buffer.from(prodKey, "hex");
        if (keyBuffer.length === this.KEY_LENGTH) {
          return keyBuffer;
        }
      } catch {
        // If hex fails, try as base64 or utf8
      }

      // Try as base64
      try {
        const keyBuffer = Buffer.from(prodKey, "base64");
        if (keyBuffer.length === this.KEY_LENGTH) {
          return keyBuffer;
        }
      } catch {
        // If base64 fails, treat as utf8
      }

      // Fallback to utf8 with padding/truncation
      const keyBuffer = Buffer.alloc(this.KEY_LENGTH);
      Buffer.from(prodKey, "utf8").copy(keyBuffer);
      return keyBuffer;
    } catch (error) {
      const e = error as Error;
      log.error("Failed to get encryption key", { error: e.message });
      throw APIError.internal("Key retrieval failed", e);
    }
  }

  /**
   * Generate a new encryption key (for setup/deployment)
   */
  static generateEncryptionKey(): string {
    return crypto.randomBytes(this.KEY_LENGTH).toString("hex");
  }

  /**
   * Validate encryption configuration
   */
  static validateConfiguration(): boolean {
    try {
      const algorithm = encryptionAlgorithm();
      return algorithm === "AES-256-GCM" || algorithm === "aes-256-gcm";
    } catch {
      return false;
    }
  }
}
