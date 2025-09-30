import { faker } from "@faker-js/faker";
import { BaseSeeder } from "./base-seeder";
import type { Organization, Project, Flow } from "../client/client";
import * as yaml from "js-yaml";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export class FlowSeeder extends BaseSeeder {
  private organizations: Organization[] = [];
  private projects: Project[] = [];

  // List of workflow YAML files to seed from agent/tests/data/
  private workflowFiles = ["doc_ai.yaml", "doc_ai_split.yaml"];

  get name(): string {
    return "Flow";
  }

  setOrganizations(organizations: Organization[]): void {
    this.organizations = organizations;
  }

  setProjects(projects: Project[]): void {
    this.projects = projects;
  }

  /**
   * Load and parse a workflow YAML file from agent/tests/data/
   */
  private loadWorkflowFromYaml(filename: string): {
    name: string;
    version: string;
    description: string;
    specification: any;
  } {
    const yamlPath = join(__dirname, "../../../agent/tests/data", filename);
    const yamlContent = readFileSync(yamlPath, "utf8");
    const parsed = yaml.load(yamlContent) as any;

    const doc = parsed.document;
    const name = doc.name;
    const version = doc.version;
    const description = `${doc.name} - DSL ${doc.dsl}`;

    // The specification is the entire parsed YAML (DSL format)
    const specification = parsed;

    return { name, version, description, specification };
  }

  /**
   * Generate a deterministic UUID based on workflow name for stable seeding
   */
  private generateDeterministicUUID(name: string): string {
    const hash = createHash("sha256").update(name).digest("hex");
    // Format as UUID v4: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
    return `${hash.substring(0, 8)}-${hash.substring(8, 12)}-4${hash.substring(13, 16)}-${hash.substring(16, 20)}-${hash.substring(20, 32)}`;
  }

  async seedBaseData(): Promise<Flow[]> {
    const flows: Flow[] = [];

    // Create a test flow for each organization's first project
    for (const organization of this.organizations) {
      const project = this.projects.find(
        (p) => p.organizationId === organization.id,
      );
      if (!project) continue;

      // Create a stable test flow with unique UUID per organization
      const testFlowId = this.generateUUID();
      const testFlow = await this.prisma.flow.upsert({
        where: {
          flowId: {
            organizationId: organization.id,
            id: testFlowId,
          },
        },
        update: {
          projectId: project.id,
          name: "test-persistence-flow",
          description: "Test flow for persistence testing",
          version: "1.0.0",
          status: "active",
        },
        create: {
          id: testFlowId,
          organizationId: organization.id,
          projectId: project.id,
          name: "test-persistence-flow",
          description: "Test flow for persistence testing",
          version: "1.0.0",
          status: "active",
          specification: {
            id: "test-persistence-flow",
            name: "Test Persistence Flow",
            version: "1.0.0",
            start: "processData",
            states: [
              {
                name: "processData",
                type: "operation",
                actionMode: "sequential",
                actions: [
                  {
                    name: "processAction",
                    functionRef: {
                      refName: "process",
                      arguments: {
                        data: "${ .input }",
                      },
                    },
                  },
                ],
                end: true,
              },
            ],
          },
          createdBy: this.generateUUID(),
          createdAt: new Date(),
        },
      });
      flows.push(testFlow);

      // Load and seed workflows from YAML files
      for (const filename of this.workflowFiles) {
        const workflow = this.loadWorkflowFromYaml(filename);
        const flowId = this.generateDeterministicUUID(workflow.name);

        const yamlFlow = await this.prisma.flow.upsert({
          where: {
            flowId: {
              organizationId: organization.id,
              id: flowId,
            },
          },
          update: {
            projectId: project.id,
            name: workflow.name,
            description: workflow.description,
            version: workflow.version,
            status: "active",
            specification: workflow.specification,
          },
          create: {
            id: flowId,
            organizationId: organization.id,
            projectId: project.id,
            name: workflow.name,
            description: workflow.description,
            version: workflow.version,
            status: "active",
            specification: workflow.specification,
            createdBy: this.generateUUID(),
            createdAt: new Date(),
          },
        });
        flows.push(yamlFlow);
      }

      // Stop after creating flows for first organization
      break;
    }

    return flows;
  }

  async seedTestData(): Promise<Flow[]> {
    if (!this.config.generateTestData || this.organizations.length === 0) {
      return [];
    }

    const flows: Flow[] = [];

    // Create additional test flows for each project
    for (const project of this.projects) {
      const flowCount = this.config.dataAmounts.flowsPerProject;

      for (let i = 0; i < flowCount; i++) {
        const flow = await this.createFlow(project);
        flows.push(flow);
      }
    }

    return flows;
  }

  private async createFlow(project: Project): Promise<Flow> {
    const flowName = faker.helpers.arrayElement([
      "invoice-processing",
      "document-extraction",
      "order-fulfillment",
      "payment-reconciliation",
      "customer-onboarding",
      "data-validation",
      "report-generation",
      "email-processing",
    ]);

    const version = `${faker.number.int({ min: 1, max: 3 })}.${faker.number.int({ min: 0, max: 9 })}.${faker.number.int({ min: 0, max: 20 })}`;

    const specification = {
      id: `${flowName}-${version}`,
      name: faker.helpers.arrayElement([
        `${flowName
          .split("-")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ")} Workflow`,
        `Automated ${flowName
          .split("-")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ")}`,
        `${flowName
          .split("-")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ")} Process`,
      ]),
      version: version,
      start: "initial",
      states: [
        {
          name: "initial",
          type: "operation",
          actionMode: "sequential",
          actions: [
            {
              name: "validateInput",
              functionRef: {
                refName: "validate",
                arguments: {
                  schema: "${ .schema }",
                  data: "${ .input }",
                },
              },
            },
          ],
          transition: "process",
        },
        {
          name: "process",
          type: "operation",
          actionMode: "sequential",
          actions: [
            {
              name: "mainProcess",
              functionRef: {
                refName: flowName.replace("-", "_"),
                arguments: {
                  data: "${ .validated_data }",
                },
              },
            },
          ],
          end: true,
        },
      ],
    };

    return await this.prisma.flow.create({
      data: {
        id: this.generateUUID(),
        organizationId: project.organizationId,
        projectId: project.id,
        name: flowName,
        description: faker.lorem.sentence(),
        version: version,
        status: "active",
        specification: specification,
        createdBy: this.generateUUID(),
        createdAt: faker.date.past(),
        updatedAt: faker.datatype.boolean(0.7) ? faker.date.recent() : null,
        updatedBy: faker.datatype.boolean(0.7) ? this.generateUUID() : null,
      },
    });
  }
}
