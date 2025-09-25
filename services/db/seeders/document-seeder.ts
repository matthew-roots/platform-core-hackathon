import log from "encore.dev/log";
import { faker } from "@faker-js/faker";
import { PrismaClient } from "@/db/client/client";
import { BaseSeeder } from "./base-seeder";
import type { SeedConfig } from "./config";

export class DocumentSeeder extends BaseSeeder {
  private workspaces: any[] = [];
  private artifacts: any[] = [];
  private documents: any[] = [];
  private documentVersions: any[] = [];
  private seedLogger = log.with({ component: "document-seeder" });

  constructor(prisma: PrismaClient, config: SeedConfig) {
    super(prisma, config);
    faker.seed(config.defaults.fakerSeed);
  }

  setWorkspaces(workspaces: any[]): void {
    this.workspaces = workspaces;
  }

  setArtifacts(artifacts: any[]): void {
    this.artifacts = artifacts;
  }

  getDocuments(): any[] {
    return this.documents;
  }

  getDocumentVersions(): any[] {
    return this.documentVersions;
  }

  get name(): string {
    return "Document";
  }

  async seedBaseData(): Promise<any[]> {
    this.seedLogger.info("No base data required for documents");
    return [];
  }

  async seedTestData(): Promise<any[]> {
    if (!this.config.generateTestData) {
      this.seedLogger.info("Skipping document test data generation", {
        environment: this.config.environment,
      });
      return [];
    }

    this.seedLogger.info("Starting document seeding...");

    if (this.workspaces.length === 0) {
      this.seedLogger.warn("No workspaces provided, loading from database");
      this.workspaces = await this.prisma.workspace.findMany({
        take: 5,
      });
    }

    if (this.workspaces.length === 0) {
      this.seedLogger.warn("No workspaces found to create documents for");
      return [];
    }

    // Get some artifacts if not provided (optional - can be null)
    if (this.artifacts.length === 0) {
      // Since artifacts might not exist yet, we'll just use null for sourceArtifactId
      this.seedLogger.info("No artifacts provided, will use null for sourceArtifactId");
    }

    const documentsToCreate = this.getDocumentsCount();

    for (let i = 0; i < documentsToCreate; i++) {
      const workspace = faker.helpers.arrayElement(this.workspaces);

      // Create document without currentVersionId first
      const document = await this.prisma.document.create({
        data: {
          workspaceId: workspace.id,
          name: faker.system.fileName(),
          description: faker.lorem.sentence(),
          type: faker.helpers.arrayElement(['invoice', 'receipt', 'contract', 'report', 'form']),
        },
      });

      this.documents.push(document);

      // Create 1-3 versions for each document
      const versionCount = faker.number.int({ min: 1, max: 3 });
      let latestVersion = null;

      for (let v = 0; v < versionCount; v++) {
        const documentVersion = await this.prisma.documentVersion.create({
          data: {
            documentId: document.id,
            versionNumber: v + 1,
            sourceArtifactId: this.artifacts.length > 0 && faker.datatype.boolean()
              ? faker.helpers.arrayElement(this.artifacts).id
              : null,
            metadata: {
              createdBy: faker.internet.email(),
              source: faker.helpers.arrayElement(["upload", "api", "integration", "migration"]),
              fileType: faker.helpers.arrayElement(["pdf", "docx", "xlsx", "csv", "txt"]),
              fileSize: faker.number.int({ min: 1024, max: 10485760 }), // 1KB to 10MB
              pageCount: faker.number.int({ min: 1, max: 100 }),
            },
          },
        });

        this.documentVersions.push(documentVersion);
        latestVersion = documentVersion;

        this.seedLogger.info(`Created document version ${v + 1} for document ${document.name}`, {
          documentId: document.id,
          versionId: documentVersion.id,
          versionNumber: documentVersion.versionNumber,
        });
      }

      // Update document with current version
      if (latestVersion) {
        await this.prisma.document.update({
          where: { id: document.id },
          data: { currentVersionId: latestVersion.id },
        });
      }

      this.seedLogger.info(`Created document ${document.name}`, {
        id: document.id,
        workspaceId: document.workspaceId,
        versions: versionCount,
      });
    }

    this.seedLogger.info("Document seeding completed", {
      documentsCreated: this.documents.length,
      versionsCreated: this.documentVersions.length,
    });

    return this.documents;
  }

  private getDocumentsCount(): number {
    switch (this.config.environment) {
      case "test":
        return 2;
      case "development":
      case "local":
        return 8;
      default:
        return 4;
    }
  }
}