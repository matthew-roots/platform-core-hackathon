import { describe, it, expect } from "vitest";
import { Document } from "./document.entity";
import { createTestDocument } from "@/work-item/tests/fixtures/item.fixtures";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";

describe("Document Entity", () => {
  describe("Document Creation", () => {
    it("should create a valid document with all required fields", () => {
      const document: Document = {
        id: TEST_UUIDS.generateTestId("doc", 1),
        itemId: TEST_UUIDS.generateTestId("item", 1),
        name: "test-document.pdf",
        contentType: "application/pdf",
        size: 1024,
        url: "https://example.com/test-document.pdf",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      expect(document.id).toBeDefined();
      expect(document.name).toBe("test-document.pdf");
      expect(document.url).toBe("https://example.com/test-document.pdf");
      expect(document.contentType).toBe("application/pdf");
      expect(document.size).toBe(1024);
    });

    it("should create documents with different file types", () => {
      const fileTypes = [
        {
          name: "document.pdf",
          url: "https://example.com/document.pdf",
          contentType: "application/pdf",
        },
        {
          name: "image.png",
          url: "https://example.com/image.png",
          contentType: "image/png",
        },
        {
          name: "spreadsheet.xlsx",
          url: "https://example.com/spreadsheet.xlsx",
          contentType:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        },
        {
          name: "presentation.pptx",
          url: "https://example.com/presentation.pptx",
          contentType:
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        },
        {
          name: "archive.zip",
          url: "https://example.com/archive.zip",
          contentType: "application/zip",
        },
      ];

      fileTypes.forEach((file, index) => {
        const doc = createTestDocument({
          id: TEST_UUIDS.generateTestId("doc", index + 1),
          name: file.name,
          url: file.url,
          contentType: file.contentType,
        });

        expect(doc.name).toBe(file.name);
        expect(doc.url).toBe(file.url);
        expect(doc.contentType).toBe(file.contentType);
        expect(doc.name).toMatch(/\.\w+$/); // Has file extension
      });
    });
  });

  describe("Document URL Validation", () => {
    it("should handle HTTPS URLs", () => {
      const doc = createTestDocument({
        url: "https://secure.example.com/document.pdf",
      });

      expect(doc.url).toMatch(/^https:\/\//);
    });

    it("should handle HTTP URLs", () => {
      const doc = createTestDocument({
        url: "http://example.com/document.pdf",
      });

      expect(doc.url).toMatch(/^http:\/\//);
    });

    it("should handle URLs with query parameters", () => {
      const doc = createTestDocument({
        url: "https://example.com/document.pdf?version=2&format=pdf",
      });

      expect(doc.url).toContain("?");
      expect(doc.url).toContain("version=2");
      expect(doc.url).toContain("format=pdf");
    });

    it("should handle URLs with fragments", () => {
      const doc = createTestDocument({
        url: "https://example.com/document.pdf#page=5",
      });

      expect(doc.url).toContain("#page=5");
    });

    it("should handle blob storage URLs", () => {
      const doc = createTestDocument({
        url: "https://storage.blob.core.windows.net/container/document.pdf",
      });

      expect(doc.url).toContain("blob.core.windows.net");
    });

    it("should handle S3 URLs", () => {
      const doc = createTestDocument({
        url: "https://bucket.s3.amazonaws.com/path/to/document.pdf",
      });

      expect(doc.url).toContain("s3.amazonaws.com");
    });
  });

  describe("Document Name", () => {
    it("should handle file names with spaces", () => {
      const doc = createTestDocument({
        name: "My Important Document.pdf",
      });

      expect(doc.name).toBe("My Important Document.pdf");
    });

    it("should handle file names with special characters", () => {
      const specialNames = [
        "document-v2.pdf",
        "document_final.pdf",
        "document.v2.0.pdf",
        "document (copy).pdf",
        "document[1].pdf",
      ];

      specialNames.forEach((fileName) => {
        const doc = createTestDocument({ name: fileName });
        expect(doc.name).toBe(fileName);
      });
    });

    it("should handle file names without extensions", () => {
      const doc = createTestDocument({
        name: "README",
      });

      expect(doc.name).toBe("README");
    });

    it("should handle very long file names", () => {
      const longName = "a".repeat(200) + ".pdf";
      const doc = createTestDocument({
        name: longName,
      });

      expect(doc.name).toBe(longName);
      expect(doc.name.length).toBe(204);
    });
  });

  describe("Document ID", () => {
    it("should have unique document IDs", () => {
      const doc1 = createTestDocument({ id: "doc-1" });
      const doc2 = createTestDocument({ id: "doc-2" });
      const doc3 = createTestDocument({ id: "doc-3" });

      expect(doc1.id).not.toBe(doc2.id);
      expect(doc2.id).not.toBe(doc3.id);
      expect(doc1.id).not.toBe(doc3.id);
    });

    it("should accept UUID format document IDs", () => {
      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const doc = createTestDocument();

      expect(doc.id).toMatch(uuidRegex);
    });
  });

  describe("Document Metadata", () => {
    it("should track document size", () => {
      const doc = createTestDocument({ size: 2048576 }); // 2MB

      expect(doc.size).toBe(2048576);
    });

    it("should track content type", () => {
      const contentTypes = [
        "application/pdf",
        "image/jpeg",
        "image/png",
        "text/plain",
        "application/json",
      ];

      contentTypes.forEach((contentType) => {
        const doc = createTestDocument({ contentType });
        expect(doc.contentType).toBe(contentType);
      });
    });

    it("should track item association", () => {
      const itemId = TEST_UUIDS.generateTestId("item", 1);
      const doc = createTestDocument({ itemId });

      expect(doc.itemId).toBe(itemId);
    });
  });

  describe("Document Collections", () => {
    it("should work in arrays", () => {
      const documents: Document[] = [
        createTestDocument({
          id: "doc-1",
          name: "file1.pdf",
        }),
        createTestDocument({
          id: "doc-2",
          name: "file2.png",
        }),
        createTestDocument({
          id: "doc-3",
          name: "file3.xlsx",
        }),
      ];

      expect(documents).toHaveLength(3);
      expect(documents[0].name).toBe("file1.pdf");
      expect(documents[1].name).toBe("file2.png");
      expect(documents[2].name).toBe("file3.xlsx");
    });

    it("should handle empty document arrays", () => {
      const documents: Document[] = [];

      expect(documents).toHaveLength(0);
      expect(documents).toEqual([]);
    });
  });

  describe("Document Timestamps", () => {
    it("should track creation and update times", () => {
      const createdAt = new Date("2024-01-01");
      const updatedAt = new Date("2024-01-02");

      const doc = createTestDocument({
        createdAt,
        updatedAt,
      });

      expect(doc.createdAt).toEqual(createdAt);
      expect(doc.updatedAt).toEqual(updatedAt);
    });

    it("should handle optional deletion timestamp", () => {
      const deletedAt = new Date("2024-01-03");
      const doc = createTestDocument({
        deletedAt,
      });

      expect(doc.deletedAt).toEqual(deletedAt);
    });

    it("should allow null deletion timestamp", () => {
      const doc = createTestDocument({
        deletedAt: null,
      });

      expect(doc.deletedAt).toBeNull();
    });
  });

  describe("Document Edge Cases", () => {
    it("should handle empty string document name", () => {
      const doc = createTestDocument({ name: "" });
      expect(doc.name).toBe("");
    });

    it("should handle empty string document URL", () => {
      const doc = createTestDocument({ url: "" });
      expect(doc.url).toBe("");
    });

    it("should handle relative URLs", () => {
      const doc = createTestDocument({
        url: "/uploads/document.pdf",
      });

      expect(doc.url).toBe("/uploads/document.pdf");
    });

    it("should handle data URLs", () => {
      const dataUrl = "data:application/pdf;base64,JVBERi0xLj...";
      const doc = createTestDocument({
        url: dataUrl,
      });

      expect(doc.url).toMatch(/^data:/);
    });

    it("should handle zero file size", () => {
      const doc = createTestDocument({ size: 0 });
      expect(doc.size).toBe(0);
    });

    it("should handle very large file sizes", () => {
      const largeSize = 5368709120; // 5GB
      const doc = createTestDocument({ size: largeSize });
      expect(doc.size).toBe(largeSize);
    });
  });
});
