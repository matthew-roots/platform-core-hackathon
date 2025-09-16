import { describe, it, expect } from "vitest";
import { IdGenerator } from "../utils/id-generator.utils";

describe("UUID v7 Validation", () => {
  describe("IdGenerator.isValidUUIDv7", () => {
    it("should validate correct UUID v7 format", () => {
      // Arrange - UUID v7 has version 7 in the correct position
      const validUUIDv7 = "01234567-89ab-7def-8123-456789abcdef";

      // Act
      const result = IdGenerator.isValidUUIDv7(validUUIDv7);

      // Assert
      expect(result).toBe(true);
    });

    it("should reject UUID v4 format", () => {
      // Arrange - UUID v4 has version 4 instead of 7
      const uuidv4 = "f47ac10b-58cc-4372-a567-0e02b2c3d479";

      // Act
      const result = IdGenerator.isValidUUIDv7(uuidv4);

      // Assert
      expect(result).toBe(false);
    });

    it("should reject invalid UUID format", () => {
      // Arrange
      const invalidUUID = "invalid-uuid";

      // Act
      const result = IdGenerator.isValidUUIDv7(invalidUUID);

      // Assert
      expect(result).toBe(false);
    });

    it("should reject UUID with wrong version", () => {
      // Arrange - UUID with version 1 instead of 7
      const uuidv1 = "01234567-89ab-1def-8123-456789abcdef";

      // Act
      const result = IdGenerator.isValidUUIDv7(uuidv1);

      // Assert
      expect(result).toBe(false);
    });

    it("should reject UUID with wrong variant", () => {
      // Arrange - UUID v7 but with wrong variant (should be 8, 9, a, or b)
      const wrongVariant = "01234567-89ab-7def-0123-456789abcdef";

      // Act
      const result = IdGenerator.isValidUUIDv7(wrongVariant);

      // Assert
      expect(result).toBe(false);
    });

    it("should accept UUID v7 with different valid variants", () => {
      // Test all valid variant values (8, 9, a, b)
      const variants = ["8", "9", "a", "b"];
      
      variants.forEach(variant => {
        const uuidWithVariant = `01234567-89ab-7def-${variant}123-456789abcdef`;
        expect(IdGenerator.isValidUUIDv7(uuidWithVariant)).toBe(true);
      });
    });

    it("should be case insensitive", () => {
      // Arrange - UUID v7 with uppercase letters
      const uppercaseUUID = "01234567-89AB-7DEF-A123-456789ABCDEF";
      const lowercaseUUID = "01234567-89ab-7def-a123-456789abcdef";

      // Act & Assert
      expect(IdGenerator.isValidUUIDv7(uppercaseUUID)).toBe(true);
      expect(IdGenerator.isValidUUIDv7(lowercaseUUID)).toBe(true);
    });
  });
});
