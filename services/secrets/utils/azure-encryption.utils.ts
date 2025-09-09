import crypto from "crypto";
import { secret } from "encore.dev/config";
import { appMeta } from "encore.dev";
import log from "encore.dev/log";
import { APIError } from "encore.dev/api";

// Encore secrets for encryption configuration
const encryptionAlgorithm = secret("SECRETSVC_ENCRYPTION_ALGORITHM"); // AES-256-GCM
const localMockEncryptionKey = secret("SECRETSVC_LOCAL_MOCK_KEY"); // For local development

export class VariableEncryption {
  private static readonly ALGORITHM = "aes-256-gcm";
  private static readonly KEY_LENGTH = 32; // 256 bits
  private static readonly IV_LENGTH = 16; // 128 bits for GCM
  private static readonly TAG_LENGTH = 16; // 128 bits for auth tag

  /**
   * Encrypt a variable value using per-organization encryption key
   */
  static async encryptValue(
    value: string,
    orgId: string,
  ): Promise<{ encryptedValue: string; nonce: string }> {
    try {
      const key = await this.getOrgEncryptionKey(orgId);
      const iv = crypto.randomBytes(this.IV_LENGTH);

      const cipher = crypto.createCipheriv(this.ALGORITHM, key, iv);

      let encrypted = cipher.update(value, "utf8", "hex");
      encrypted += cipher.final("hex");

      const authTag = cipher.getAuthTag();

      // Combine IV + AuthTag + Encrypted data
      const encryptedValue =
        iv.toString("hex") + authTag.toString("hex") + encrypted;

      log.debug("Variable encrypted successfully", {
        orgId,
        valueLength: value.length,
        encryptedLength: encryptedValue.length,
      });

      return {
        encryptedValue,
        nonce: iv.toString("hex"),
      };
    } catch (error) {
      const e = error as Error;
      log.error("Failed to encrypt variable", { orgId, error: e.message });
      throw APIError.internal("Encryption failed", e);
    }
  }

  /**
   * Decrypt a variable value using per-organization encryption key
   */
  static async decryptValue(
    encryptedValue: string,
    nonce: string,
    orgId: string,
  ): Promise<string> {
    try {
      const key = await this.getOrgEncryptionKey(orgId);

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
        orgId,
        encryptedLength: encryptedValue.length,
      });

      return decrypted;
    } catch (error) {
      const e = error as Error;
      log.error("Failed to decrypt variable", { orgId, error: e.message });
      throw APIError.internal("Decryption failed", e);
    }
  }

  /**
   * Get per-organization encryption key
   * In production: from Kubernetes secret
   * In local development: from secrets.local.cue mock
   */
  private static async getOrgEncryptionKey(orgId: string): Promise<Buffer> {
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

        // Derive a consistent key for this org using PBKDF2
        return crypto.pbkdf2Sync(
          mockKey,
          orgId,
          10000,
          this.KEY_LENGTH,
          "sha256",
        );
      }

      // Production: Get from Kubernetes secret
      // This would integrate with the K8s API to retrieve the secret
      // For now, we'll use a placeholder that would be implemented later
      throw new Error(
        "Kubernetes secrets integration not yet implemented - use local development mode",
      );
    } catch (error) {
      const e = error as Error;
      log.error("Failed to get encryption key", { orgId, error: e.message });
      throw APIError.internal("Key retrieval failed", e);
    }
  }

  /**
   * Generate a new encryption key for an organization (used during org creation)
   */
  static generateOrgEncryptionKey(): string {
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
