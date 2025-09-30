import { faker } from "@faker-js/faker";
import { BaseSeeder } from "./base-seeder";
import type {
  Organization,
  Flow,
  FlowExecution,
  StepExecution,
  Item,
  Document,
  Field,
  Artifact,
  Checkpoint,
  User,
  Project,
} from "../client/client";

interface PersistenceData {
  flowExecutions: FlowExecution[];
  stepExecutions: StepExecution[];
  items: Item[];
  documents: Document[];
  fields: Field[];
  artifacts: Artifact[];
  checkpoints: Checkpoint[];
}

export class PersistenceSeeder extends BaseSeeder {
  private organizations: Organization[] = [];
  private flows: Flow[] = [];
  private flowExecutions: FlowExecution[] = [];
  private users: User[] = [];
  private projects: Project[] = [];

  get name(): string {
    return "Persistence";
  }

  getFlowExecutions(): FlowExecution[] {
    return this.flowExecutions;
  }

  setOrganizations(organizations: Organization[]): void {
    this.organizations = organizations;
  }

  setFlows(flows: Flow[]): void {
    this.flows = flows;
  }

  setUsers(users: User[]): void {
    this.users = users;
  }

  setProjects(projects: Project[]): void {
    this.projects = projects;
  }

  async seedBaseData(): Promise<any[]> {
    // No base data required for persistence layer
    return [];
  }

  async seedTestData(): Promise<PersistenceData[]> {
    if (!this.config.generateTestData || this.organizations.length === 0) {
      return [];
    }

    const persistenceData: PersistenceData[] = [];

    // Create persistence data for each organization
    for (const organization of this.organizations) {
      const data =
        await this.createPersistenceDataForOrganization(organization);
      persistenceData.push(data);
      // Store flow executions for later use
      this.flowExecutions.push(...data.flowExecutions);
    }

    return persistenceData;
  }

  private async createPersistenceDataForOrganization(
    organization: Organization,
  ): Promise<PersistenceData> {
    const flowExecutionCount = this.config.dataAmounts.flowExecutionsPerOrganization;
    const flowExecutions: FlowExecution[] = [];
    const stepExecutions: StepExecution[] = [];
    const items: Item[] = [];
    const documents: Document[] = [];
    const fields: Field[] = [];
    const artifacts: Artifact[] = [];
    const checkpoints: Checkpoint[] = [];

    // Create flow executions
    for (let i = 0; i < flowExecutionCount; i++) {
      const flowExecution = await this.createFlowExecution(organization);
      if (flowExecution) {
        flowExecutions.push(flowExecution);

        // Create step executions for each flow
        const stepCount = faker.number.int({ min: 3, max: 8 });
        for (let j = 0; j < stepCount; j++) {
          const stepExecution = await this.createStepExecution(
            flowExecution,
            organization,
          );
          stepExecutions.push(stepExecution);
        }

        // Create items for this flow execution
        const itemCount = faker.number.int({ min: 5, max: 15 });
        for (let k = 0; k < itemCount; k++) {
          const item = await this.createItem(
            flowExecution,
            organization,
            stepExecutions,
          );
          items.push(item);

          // Create documents for each item
          const docCount = faker.number.int({ min: 1, max: 4 });
          for (let l = 0; l < docCount; l++) {
            const document = await this.createDocument(
              item,
              flowExecution,
              organization,
              stepExecutions,
            );
            documents.push(document);

            // Create fields for each document (use unique keys)
            const availableFieldKeys = [
              "invoice_number",
              "date",
              "amount",
              "vendor",
              "tax_amount",
              "currency",
              "due_date",
              "line_items",
              "subtotal",
              "description",
            ];
            const fieldCount = Math.min(
              faker.number.int({ min: 3, max: 10 }),
              availableFieldKeys.length,
            );
            const selectedKeys = faker.helpers.arrayElements(
              availableFieldKeys,
              fieldCount,
            );

            for (const fieldKey of selectedKeys) {
              const field = await this.createField(
                document,
                item,
                organization,
                fieldKey,
              );
              fields.push(field);
            }

            // Create artifacts for some documents
            if (faker.datatype.boolean(0.7)) {
              const artifact = await this.createArtifact(
                organization,
                item,
                document,
                flowExecution,
                stepExecutions,
              );
              artifacts.push(artifact);
            }
          }
        }

        // Create checkpoints for this flow execution
        const checkpointCount = faker.number.int({ min: 2, max: 6 });
        for (let n = 0; n < checkpointCount; n++) {
          const checkpoint = await this.createCheckpoint(
            flowExecution,
            stepExecutions,
            n,
          );
          checkpoints.push(checkpoint);
        }
      }
    }

    return {
      flowExecutions,
      stepExecutions,
      items,
      documents,
      fields,
      artifacts,
      checkpoints,
    };
  }

  private async createFlowExecution(
    organization: Organization,
  ): Promise<FlowExecution | null> {
    // Find a flow for this organization
    const orgFlows = this.flows.filter(
      (f: any) => f.organizationId === organization.id,
    );
    if (orgFlows.length === 0) {
      this.logger.warn(
        `No flows found for organization ${organization.id}, skipping flow execution creation`,
      );
      return null;
    }
    const flow = faker.helpers.arrayElement(orgFlows);

    const startedAt = faker.date.past();
    const isCompleted = faker.datatype.boolean(0.7);
    const isFailed = !isCompleted && faker.datatype.boolean(0.2);

    let completedAt: Date | null = null;
    let duration: number | null = null;

    if (isCompleted) {
      completedAt = faker.date.between({ from: startedAt, to: new Date() });
      duration = completedAt.getTime() - startedAt.getTime();
    } else if (isFailed) {
      const failedAt = faker.date.between({ from: startedAt, to: new Date() });
      duration = failedAt.getTime() - startedAt.getTime();
    }

    const stepCount = faker.number.int({ min: 3, max: 8 });
    const completedSteps = isCompleted
      ? stepCount
      : faker.number.int({ min: 0, max: stepCount });
    const failedSteps = isFailed ? faker.number.int({ min: 1, max: 3 }) : 0;

    return await this.prisma.flowExecution.create({
      data: {
        id: this.generateUUID(),
        organizationId: organization.id,
        flowId: flow.id,
        status: isCompleted
          ? "completed"
          : isFailed
            ? "failed"
            : faker.helpers.arrayElement(["running", "paused", "waiting"]),
        startedAt,
        completedAt,
        input: {
          source: faker.helpers.arrayElement(["api", "webhook", "manual"]),
          initiator: faker.internet.email(),
          parameters: {
            batchSize: faker.number.int({ min: 10, max: 100 }),
            timeout: faker.number.int({ min: 30, max: 300 }),
            stepCount,
            completedSteps,
            failedSteps,
            retryCount: faker.number.int({ min: 0, max: 3 }),
          },
        },
        output: isCompleted
          ? {
              itemsProcessed: completedSteps,
              totalDuration: duration,
              summary: faker.lorem.sentence(),
            }
          : {},
        error: isFailed
          ? {
              code: faker.helpers.arrayElement([
                "TIMEOUT",
                "VALIDATION_ERROR",
                "EXTERNAL_API_ERROR",
              ]),
              message: faker.lorem.sentence(),
              details: {
                step: faker.lorem.word(),
                timestamp: new Date().toISOString(),
              },
            }
          : {},
        createdAt: startedAt,
        createdBy: this.getSystemUserId(),
        updatedAt: completedAt || undefined,
        updatedBy: completedAt ? this.getSystemUserId() : undefined,
      },
    });
  }

  private async createStepExecution(
    flowExecution: FlowExecution,
    organization: Organization,
  ): Promise<StepExecution> {
    const startedAt = faker.date.between({
      from: flowExecution.startedAt || new Date(),
      to: flowExecution.completedAt || new Date(),
    });

    const isCompleted = faker.datatype.boolean(0.8);
    const isFailed = !isCompleted && faker.datatype.boolean(0.3);

    let completedAt: Date | null = null;
    let duration: number | null = null;

    if (isCompleted) {
      completedAt = faker.date.soon({ days: 1, refDate: startedAt });
      duration = completedAt.getTime() - startedAt.getTime();
    } else if (isFailed) {
      const failedAt = faker.date.soon({ days: 1, refDate: startedAt });
      duration = failedAt.getTime() - startedAt.getTime();
    }

    const retryCount = faker.number.int({ min: 0, max: 3 });

    return await this.prisma.stepExecution.create({
      data: {
        id: this.generateUUID(),
        flowExecutionId: flowExecution.id,
        organizationId: organization.id,
        step_name: faker.helpers.arrayElement([
          "Extract Data",
          "Validate Fields",
          "Transform",
          "Call External API",
        ]),
        step_type: faker.helpers.arrayElement([
          "document_extraction",
          "field_validation",
          "data_transformation",
          "external_api_call",
        ]),
        status: isCompleted
          ? "completed"
          : isFailed
            ? "failed"
            : faker.helpers.arrayElement(["running", "waiting", "retrying"]),
        startedAt,
        completedAt,
        retry_count: retryCount,
        input: {
          documents: [this.generateUUID()],
          configuration: {
            timeout: faker.number.int({ min: 30, max: 120 }),
            retries: faker.number.int({ min: 1, max: 3 }),
          },
        },
        output: isCompleted
          ? {
              extractedFields: faker.number.int({ min: 5, max: 20 }),
              confidence: faker.number.float({ min: 0.7, max: 1.0 }),
              processingTime: duration,
            }
          : {},
        error: isFailed
          ? {
              type: faker.helpers.arrayElement([
                "timeout",
                "validation",
                "extraction",
              ]),
              message: faker.lorem.sentence(),
              retryable: faker.datatype.boolean(),
            }
          : {},
        createdAt: startedAt,
        updatedAt: completedAt || undefined,
      },
    });
  }

  private async createItem(
    flowExecution: FlowExecution,
    organization: Organization,
    stepExecutions: StepExecution[],
  ): Promise<Item> {
    const stepExecution = faker.helpers.arrayElement([
      null,
      ...stepExecutions.filter((s) => s.flowExecutionId === flowExecution.id),
    ]);
    const status = faker.helpers.arrayElement([
      "QUEUED",
      "IN_PROGRESS",
      "COMPLETE",
      "FAILED",
      "CLOSED",
    ]);

    // Get a random project for this organization
    const orgProjects = this.projects.filter(
      (p) => p.organizationId === organization.id,
    );
    if (orgProjects.length === 0) {
      this.logger.warn(
        `No projects found for organization ${organization.id}, skipping item creation`,
      );
      return null as any;
    }
    const project = faker.helpers.arrayElement(orgProjects);

    // Get random users for assignment
    const orgUsers = this.users.filter((u) => u.id); // All users can be assigned
    if (orgUsers.length === 0) {
      this.logger.warn(`No users found, skipping item creation`);
      return null as any;
    }
    const assignedToUser = faker.helpers.arrayElement(orgUsers);
    const assignedByUser = faker.helpers.arrayElement(orgUsers);
    const lastUpdatedByUser = faker.helpers.arrayElement(orgUsers);

    const createdAt = faker.date.between({
      from: flowExecution.startedAt || new Date(),
      to: new Date(),
    });

    // Generate a sequential display ID (in real system this would be auto-increment)
    const displayId = faker.number.int({ min: 1000, max: 99999 });

    return await this.prisma.item.create({
      data: {
        id: this.generateUUID(),
        organizationId: organization.id,
        displayId,
        projectId: project.id,
        assignedTo: assignedToUser.id,
        assignedBy: assignedByUser.id,
        lastUpdatedBy: lastUpdatedByUser.id,
        flowExecutionId: flowExecution.id,
        stepExecutionId: stepExecution?.id || null,
        status,
        createdAt,
        updatedAt: createdAt,
        agentSummary: status === "COMPLETE" ? faker.lorem.sentence() : null,
        agentProcessingTime:
          status === "COMPLETE"
            ? faker.number.int({ min: 1000, max: 30000 })
            : null,
      },
    });
  }

  private async createDocument(
    item: Item,
    flowExecution: FlowExecution,
    organization: Organization,
    stepExecutions: StepExecution[],
  ): Promise<Document> {
    const stepExecution = faker.helpers.arrayElement([
      null,
      ...stepExecutions.filter((s) => s.flowExecutionId === flowExecution.id),
    ]);
    const docType = faker.helpers.arrayElement([
      "pdf",
      "image",
      "text",
      "xml",
      "json",
    ]);
    const mimeType = {
      pdf: "application/pdf",
      image: faker.helpers.arrayElement([
        "image/jpeg",
        "image/png",
        "image/tiff",
      ]),
      text: "text/plain",
      xml: "application/xml",
      json: "application/json",
    }[docType];

    const size = BigInt(faker.number.int({ min: 1024, max: 10485760 })); // 1KB to 10MB
    const pageCount =
      docType === "pdf"
        ? faker.number.int({ min: 1, max: 50 })
        : docType === "image"
          ? 1
          : null;

    return await this.prisma.document.create({
      data: {
        id: this.generateUUID(),
        itemId: item.id,
        organizationId: organization.id,
        flowExecutionId: flowExecution.id,
        stepExecutionId: stepExecution?.id || null,
        externalId: `doc-${faker.string.alphanumeric(12)}`,
        type: docType,
        name: `${faker.system.fileName({ extensionCount: 0 })}.${docType}`,
        mimeType,
        size,
        storageUri: `blob://${organization.id}/${item.id}/${faker.string.uuid()}.${docType}`,
        content:
          docType === "text"
            ? faker.lorem.paragraphs(3).replace(/[\r\n\t]/g, " ")
            : null,
        status: faker.helpers.arrayElement([
          "pending",
          "processing",
          "completed",
          "failed",
        ]),
        pageCount,
        language: faker.helpers.arrayElement(["en", "es", "fr", "de", null]),
        createdAt: item.createdAt,
        updatedAt: faker.date.soon({ days: 1, refDate: item.createdAt }),
        processedAt: faker.datatype.boolean(0.7)
          ? faker.date.soon({ days: 1, refDate: item.createdAt })
          : null,
      },
    });
  }

  private async createField(
    document: Document,
    item: Item,
    organization: Organization,
    fieldKey: string,
  ): Promise<Field> {
    const fieldType =
      {
        invoice_number: "string",
        date: "date",
        amount: "number",
        vendor: "string",
        tax_amount: "number",
        currency: "string",
        due_date: "date",
        line_items: "array",
        subtotal: "number",
        description: "string",
      }[fieldKey] || "string";

    let value: any;
    switch (fieldType) {
      case "number":
        value = faker.number.float({ min: 0, max: 10000, fractionDigits: 2 });
        break;
      case "date":
        value = faker.date.recent().toISOString();
        break;
      case "array":
        value = Array.from(
          { length: faker.number.int({ min: 1, max: 5 }) },
          () => ({
            description: faker.commerce.productName(),
            quantity: faker.number.int({ min: 1, max: 10 }),
            price: faker.number.float({
              min: 10,
              max: 1000,
              fractionDigits: 2,
            }),
          }),
        );
        break;
      default:
        value =
          fieldKey === "vendor"
            ? faker.company.name()
            : faker.lorem.words({ min: 1, max: 5 });
    }

    const confidence = faker.number.float({ min: 0.5, max: 1.0 });
    const isValid = confidence > 0.8 || faker.datatype.boolean(0.9);

    return await this.prisma.field.create({
      data: {
        id: this.generateUUID(),
        documentId: document.id,
        itemId: item.id,
        organizationId: organization.id,
        key: fieldKey,
        type: fieldType,
        value,
        confidence,
        boundingBox:
          document.type === "pdf" || document.type === "image"
            ? {
                x: faker.number.int({ min: 0, max: 800 }),
                y: faker.number.int({ min: 0, max: 1000 }),
                width: faker.number.int({ min: 50, max: 200 }),
                height: faker.number.int({ min: 20, max: 100 }),
              }
            : {},
        pageNumber: document.pageCount
          ? faker.number.int({ min: 1, max: document.pageCount })
          : null,
        isValid,
        validationError: !isValid
          ? faker.helpers.arrayElement([
              "Format mismatch",
              "Missing required field",
              "Invalid date format",
              "Value out of range",
              "Confidence too low",
            ])
          : null,
        createdAt: document.createdAt,
        updatedAt: faker.date.soon({ days: 1, refDate: document.createdAt }),
        extractedAt: faker.date.soon({ days: 1, refDate: document.createdAt }),
        validatedAt: isValid
          ? faker.date.soon({ days: 1, refDate: document.createdAt })
          : null,
      },
    });
  }

  private async createArtifact(
    organization: Organization,
    item?: Item,
    document?: Document,
    flowExecution?: FlowExecution,
    stepExecutions?: StepExecution[],
  ): Promise<Artifact> {
    const stepExecution = stepExecutions
      ? faker.helpers.arrayElement([null, ...stepExecutions])
      : null;
    const artifactType = faker.helpers.arrayElement([
      "image",
      "json",
      "binary",
      "text",
      "processed_image",
    ]);
    const storageType = faker.helpers.arrayElement([
      "blob",
      "s3",
      "gcs",
      "local",
    ]);

    const size = BigInt(faker.number.int({ min: 1024, max: 52428800 })); // 1KB to 50MB
    const uri = `${storageType}://${organization.id}/artifacts/${faker.string.uuid()}.${artifactType}`;

    return await this.prisma.artifact.create({
      data: {
        id: this.generateUUID(),
        organizationId: organization.id,
        itemId: item?.id || null,
        documentId: document?.id || null,
        flowExecutionId: flowExecution?.id || null,
        stepExecutionId: stepExecution?.id || null,
        type: artifactType,
        storageType,
        uri,
        size,
        checksum: faker.string.hexadecimal({ length: 64, prefix: "" }),
        metadata: {
          originalName: faker.system.fileName(),
          processedBy: faker.helpers.arrayElement([
            "ocr_engine",
            "ml_model",
            "user_upload",
          ]),
          version: faker.system.semver(),
          tags: faker.helpers.arrayElements(
            ["extracted", "validated", "processed"],
            { min: 0, max: 3 },
          ),
        },
        mimeType: {
          image: faker.helpers.arrayElement([
            "image/jpeg",
            "image/png",
            "image/tiff",
          ]),
          json: "application/json",
          binary: "application/octet-stream",
          text: "text/plain",
          processed_image: "image/png",
        }[artifactType],
        encoding: artifactType === "text" ? "utf-8" : null,
        createdAt: faker.date.recent(),
        expiresAt: faker.datatype.boolean(0.3) ? faker.date.future() : null,
        accessedAt: faker.datatype.boolean(0.6) ? faker.date.recent() : null,
        accessCount: faker.number.int({ min: 0, max: 20 }),
      },
    });
  }

  private async createCheckpoint(
    flowExecution: FlowExecution,
    stepExecutions: StepExecution[],
    sequenceNumber: number,
  ): Promise<Checkpoint> {
    const relatedStepExecution = faker.helpers.arrayElement([
      null,
      ...stepExecutions.filter((s) => s.flowExecutionId === flowExecution.id),
    ]);
    const isRestorePoint = sequenceNumber === 0 || faker.datatype.boolean(0.2);

    const runId = `temporal-${faker.string.alphanumeric(10)}`;
    const state = {
      currentStep: sequenceNumber,
      completedSteps: Math.min(sequenceNumber, stepExecutions.length),
      variables: {
        totalItems: faker.number.int({ min: 10, max: 100 }),
        processedItems: faker.number.int({ min: 0, max: sequenceNumber * 10 }),
        errors: faker.number.int({ min: 0, max: 3 }),
      },
      timestamp: new Date().toISOString(),
    };

    const artifactIds = Array.from(
      { length: faker.number.int({ min: 0, max: 5 }) },
      () => this.generateUUID(),
    );

    return await this.prisma.checkpoint.create({
      data: {
        id: this.generateUUID(),
        organizationId: flowExecution.organizationId,
        flowExecutionId: flowExecution.id,
        stepExecutionId: relatedStepExecution?.id || null,
        runId,
        sequenceNumber,
        state,
        artifactIds,
        metadata: {
          checkpointType: isRestorePoint ? "restore_point" : "progress",
          memoryUsage: faker.number.int({ min: 100, max: 2000 }), // MB
          duration: faker.number.int({ min: 100, max: 5000 }), // ms
        },
        isRestorePoint,
        createdAt: faker.date.between({
          from: flowExecution.startedAt || new Date(),
          to: flowExecution.completedAt || new Date(),
        }),
        restoredAt: faker.datatype.boolean(0.1) ? faker.date.recent() : null,
      },
    });
  }
}
