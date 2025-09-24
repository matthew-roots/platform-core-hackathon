/**
 * Integration tests for work-item document endpoints
 * These tests require seeded data in the database
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/db/connection";

describe("Work Item Document Endpoints Integration Tests", () => {
  let testTenantId: string;
  let testProjectId: string; 
  let testItemId: string;
  let testDocumentId: string;

  beforeAll(async () => {
    // Find test data in the database from our seed-minimal script
    const tenant = await prisma.tenant.findFirst({
      where: {
        name: "Test Tenant"
      }
    });
    if (!tenant) {
      throw new Error("No test tenant found in database. Run 'encore exec -- npx tsx ./seed-minimal.ts' first in the /services/db directory.");
    }
    testTenantId = tenant.id;

    const project = await prisma.project.findFirst({
      where: { 
        tenantId: testTenantId,
        name: "Test Project"
      }
    });
    if (!project) {
      throw new Error("No test project found in database.");
    }
    testProjectId = project.id;

    const item = await prisma.item.findFirst({
      where: { tenantId: testTenantId }
    });
    if (!item) {
      throw new Error("No test item found in database.");
    }
    testItemId = item.id;

    const document = await prisma.document.findFirst({
      where: { itemId: testItemId }
    });
    if (!document) {
      throw new Error("No test document found in database.");
    }
    testDocumentId = document.id;

    console.log(`Using test data: tenant=${testTenantId}, project=${testProjectId}, item=${testItemId}, document=${testDocumentId}`);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe("GET /items/:id/full", () => {
    it("should return item with documents but no fields when includeFields=false", async () => {
      const response = await fetch(
        `http://127.0.0.1:4000/items/${testItemId}/full?projectId=${testProjectId}&includeFields=false`
      );

      expect(response.status).toBe(200);
      const result = await response.json();
      
      expect(result).toHaveProperty("success", true);
      expect(result).toHaveProperty("data");
      expect(result.data).toHaveProperty("id", testItemId);
      expect(result.data).toHaveProperty("documents");
      expect(Array.isArray(result.data.documents)).toBe(true);
      expect(result.data.documents.length).toBeGreaterThan(0);
      
      // Check that documents don't have fields when includeFields=false
      result.data.documents.forEach((doc: any) => {
        expect(doc).not.toHaveProperty("fields");
      });
    });

    it("should return item with documents and fields when includeFields=true", async () => {
      const response = await fetch(
        `http://127.0.0.1:4000/items/${testItemId}/full?projectId=${testProjectId}&includeFields=true`
      );

      expect(response.status).toBe(200);
      const result = await response.json();
      
      expect(result).toHaveProperty("success", true);
      expect(result.data).toHaveProperty("documents");
      expect(Array.isArray(result.data.documents)).toBe(true);
      
      // Check that documents have fields when includeFields=true
      if (result.data.documents.length > 0) {
        const docWithFields = result.data.documents.find((doc: any) => doc.fields && doc.fields.length > 0);
        if (docWithFields) {
          expect(Array.isArray(docWithFields.fields)).toBe(true);
          expect(docWithFields.fields[0]).toHaveProperty("key");
          expect(docWithFields.fields[0]).toHaveProperty("value");
          expect(docWithFields.fields[0]).toHaveProperty("type");
        }
      }
    });
  });

  describe("GET /items/:id/with-fields", () => {
    it("should return item with all fields flattened", async () => {
      const response = await fetch(
        `http://127.0.0.1:4000/items/${testItemId}/with-fields?projectId=${testProjectId}`
      );

      expect(response.status).toBe(200);
      const result = await response.json();
      
      expect(result).toHaveProperty("success", true);
      expect(result.data).toHaveProperty("id", testItemId);
      expect(result.data).toHaveProperty("fields");
      expect(Array.isArray(result.data.fields)).toBe(true);
      
      if (result.data.fields.length > 0) {
        const field = result.data.fields[0];
        expect(field).toHaveProperty("key");
        expect(field).toHaveProperty("value");
        expect(field).toHaveProperty("type");
        expect(field).toHaveProperty("documentId");
        expect(field).toHaveProperty("itemId", testItemId);
      }
    });
  });

  describe("GET /items/:id/with-fields-and-documents", () => {
    it("should return item with both documents and fields separately", async () => {
      const response = await fetch(
        `http://127.0.0.1:4000/items/${testItemId}/with-fields-and-documents?projectId=${testProjectId}`
      );

      expect(response.status).toBe(200);
      const result = await response.json();
      
      expect(result).toHaveProperty("success", true);
      expect(result.data).toHaveProperty("id", testItemId);
      expect(result.data).toHaveProperty("documents");
      expect(result.data).toHaveProperty("fields");
      expect(Array.isArray(result.data.documents)).toBe(true);
      expect(Array.isArray(result.data.fields)).toBe(true);
      
      // Verify documents structure
      if (result.data.documents.length > 0) {
        const doc = result.data.documents[0];
        expect(doc).toHaveProperty("id");
        expect(doc).toHaveProperty("type");
        expect(doc).toHaveProperty("name");
        expect(doc).toHaveProperty("itemId", testItemId);
      }
      
      // Verify fields structure
      if (result.data.fields.length > 0) {
        const field = result.data.fields[0];
        expect(field).toHaveProperty("key");
        expect(field).toHaveProperty("value");
        expect(field).toHaveProperty("itemId", testItemId);
      }
    });
  });

  describe("GET /items/:id/documents", () => {
    it("should return all documents for the item", async () => {
      const response = await fetch(
        `http://127.0.0.1:4000/items/${testItemId}/documents?projectId=${testProjectId}`
      );

      expect(response.status).toBe(200);
      const result = await response.json();
      
      expect(result).toHaveProperty("success", true);
      expect(result.data).toHaveProperty("documents");
      expect(result.data).toHaveProperty("total");
      expect(Array.isArray(result.data.documents)).toBe(true);
      expect(typeof result.data.total).toBe("number");
      expect(result.data.total).toBeGreaterThan(0);
      
      const doc = result.data.documents[0];
      expect(doc).toHaveProperty("id");
      expect(doc).toHaveProperty("itemId", testItemId);
      expect(doc).toHaveProperty("type");
      expect(doc).toHaveProperty("status");
    });

    it("should filter documents by type", async () => {
      const response = await fetch(
        `http://127.0.0.1:4000/items/${testItemId}/documents?projectId=${testProjectId}&type=pdf`
      );

      expect(response.status).toBe(200);
      const result = await response.json();
      
      expect(result).toHaveProperty("success", true);
      
      // If there are any documents, they should all be PDFs
      if (result.data.documents.length > 0) {
        result.data.documents.forEach((doc: any) => {
          expect(doc.type).toBe("pdf");
        });
      }
    });

    it("should include fields when includeFields=true", async () => {
      const response = await fetch(
        `http://127.0.0.1:4000/items/${testItemId}/documents?projectId=${testProjectId}&includeFields=true`
      );

      expect(response.status).toBe(200);
      const result = await response.json();
      
      expect(result).toHaveProperty("success", true);
      
      if (result.data.documents.length > 0) {
        const docWithFields = result.data.documents.find((doc: any) => doc.fields && doc.fields.length > 0);
        if (docWithFields) {
          expect(Array.isArray(docWithFields.fields)).toBe(true);
          expect(docWithFields.fields[0]).toHaveProperty("key");
          expect(docWithFields.fields[0]).toHaveProperty("value");
        }
      }
    });
  });

  describe("GET /items/:id/fields", () => {
    it("should return all fields for the item", async () => {
      const response = await fetch(
        `http://127.0.0.1:4000/items/${testItemId}/fields?projectId=${testProjectId}`
      );

      expect(response.status).toBe(200);
      const result = await response.json();
      
      expect(result).toHaveProperty("success", true);
      expect(result.data).toHaveProperty("fields");
      expect(result.data).toHaveProperty("total");
      expect(Array.isArray(result.data.fields)).toBe(true);
      expect(typeof result.data.total).toBe("number");
      
      if (result.data.fields.length > 0) {
        const field = result.data.fields[0];
        expect(field).toHaveProperty("id");
        expect(field).toHaveProperty("key");
        expect(field).toHaveProperty("value");
        expect(field).toHaveProperty("type");
        expect(field).toHaveProperty("itemId", testItemId);
        expect(field).toHaveProperty("documentId");
        expect(field).toHaveProperty("isValid");
      }
    });

    it("should filter fields by key", async () => {
      const response = await fetch(
        `http://127.0.0.1:4000/items/${testItemId}/fields?projectId=${testProjectId}&key=amount`
      );

      expect(response.status).toBe(200);
      const result = await response.json();
      
      expect(result).toHaveProperty("success", true);
      
      // If there are any fields, they should all have the key "amount"
      if (result.data.fields.length > 0) {
        result.data.fields.forEach((field: any) => {
          expect(field.key).toBe("amount");
        });
      }
    });
  });

  describe("GET /items/:itemId/documents/:id", () => {
    it("should return a specific document", async () => {
      const response = await fetch(
        `http://127.0.0.1:4000/items/${testItemId}/documents/${testDocumentId}?projectId=${testProjectId}`
      );

      expect(response.status).toBe(200);
      const result = await response.json();
      
      expect(result).toHaveProperty("success", true);
      expect(result.data).toHaveProperty("id", testDocumentId);
      expect(result.data).toHaveProperty("itemId", testItemId);
      expect(result.data).toHaveProperty("type");
      expect(result.data).toHaveProperty("name");
      expect(result.data).toHaveProperty("status");
      expect(result.data).toHaveProperty("storageUri");
    });

    it("should include fields when includeFields=true", async () => {
      const response = await fetch(
        `http://127.0.0.1:4000/items/${testItemId}/documents/${testDocumentId}?projectId=${testProjectId}&includeFields=true`
      );

      expect(response.status).toBe(200);
      const result = await response.json();
      
      expect(result).toHaveProperty("success", true);
      expect(result.data).toHaveProperty("id", testDocumentId);
      
      if (result.data.fields && result.data.fields.length > 0) {
        expect(Array.isArray(result.data.fields)).toBe(true);
        const field = result.data.fields[0];
        expect(field).toHaveProperty("key");
        expect(field).toHaveProperty("value");
        expect(field).toHaveProperty("documentId", testDocumentId);
      }
    });
  });

  describe("Error handling", () => {
    it("should return 404 for non-existent item", async () => {
      const fakeItemId = "00000000-0000-0000-0000-000000000000";
      const response = await fetch(
        `http://127.0.0.1:4000/items/${fakeItemId}/full?projectId=${testProjectId}`
      );

      expect(response.status).toBe(404);
    });

    it("should return 400 for missing projectId", async () => {
      const response = await fetch(
        `http://127.0.0.1:4000/items/${testItemId}/full`
      );

      expect(response.status).toBe(400);
    });

    it("should return 404 for non-existent document", async () => {
      const fakeDocumentId = "00000000-0000-0000-0000-000000000000";
      const response = await fetch(
        `http://127.0.0.1:4000/items/${testItemId}/documents/${fakeDocumentId}?projectId=${testProjectId}`
      );

      expect(response.status).toBe(404);
    });
  });
});