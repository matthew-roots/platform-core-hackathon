import { faker } from "@faker-js/faker";
import { BaseSeeder } from "./base-seeder";
import type { Tenant, Project, Flow } from "../client/client";

export class FlowSeeder extends BaseSeeder {
  private tenants: Tenant[] = [];
  private projects: Project[] = [];

  get name(): string {
    return "Flow";
  }

  setTenants(tenants: Tenant[]): void {
    this.tenants = tenants;
  }

  setProjects(projects: Project[]): void {
    this.projects = projects;
  }

  async seedBaseData(): Promise<Flow[]> {
    const flows: Flow[] = [];

    // Create a test flow for each tenant's first project
    for (const tenant of this.tenants) {
      const project = this.projects.find(p => p.tenantId === tenant.id);
      if (!project) continue;

      // Create a stable test flow with a fixed UUID
      const testFlow = await this.prisma.flow.create({
        data: {
          id: "2f96fac5-b95b-43dd-883a-339cb4311eb9", // Fixed valid UUID for testing
          tenantId: tenant.id,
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
                        data: "${ .input }"
                      }
                    }
                  }
                ],
                end: true
              }
            ]
          },
          createdBy: this.generateUUID(),
          createdAt: new Date(),
        },
      });
      flows.push(testFlow);

      // Stop after creating one test flow
      break;
    }

    return flows;
  }

  async seedTestData(): Promise<Flow[]> {
    if (!this.config.generateTestData || this.tenants.length === 0) {
      return [];
    }

    const flows: Flow[] = [];

    // Create additional test flows for each project
    for (const project of this.projects) {
      const flowCount = this.config.dataAmounts.small;
      
      for (let i = 0; i < flowCount; i++) {
        const flow = await this.createFlow(project);
        flows.push(flow);
      }
    }

    return flows;
  }

  private async createFlow(project: Project): Promise<Flow> {
    const flowName = faker.helpers.arrayElement([
      'invoice-processing',
      'document-extraction',
      'order-fulfillment',
      'payment-reconciliation',
      'customer-onboarding',
      'data-validation',
      'report-generation',
      'email-processing',
    ]);

    const version = `${faker.number.int({ min: 1, max: 3 })}.${faker.number.int({ min: 0, max: 9 })}.${faker.number.int({ min: 0, max: 20 })}`;
    
    const specification = {
      id: `${flowName}-${version}`,
      name: faker.helpers.arrayElement([
        `${flowName.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Workflow`,
        `Automated ${flowName.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`,
        `${flowName.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} Process`,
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
                  data: "${ .input }"
                }
              }
            }
          ],
          transition: "process"
        },
        {
          name: "process",
          type: "operation",
          actionMode: "sequential",
          actions: [
            {
              name: "mainProcess",
              functionRef: {
                refName: flowName.replace('-', '_'),
                arguments: {
                  data: "${ .validated_data }"
                }
              }
            }
          ],
          end: true
        }
      ]
    };

    return await this.prisma.flow.create({
      data: {
        id: this.generateUUID(),
        tenantId: project.tenantId,
        projectId: project.id,
        name: flowName,
        description: faker.lorem.sentence(),
        version: version,
        status: faker.helpers.arrayElement(['active', 'inactive', 'draft', 'archived']),
        specification: specification,
        createdBy: this.generateUUID(),
        createdAt: faker.date.past(),
        updatedAt: faker.datatype.boolean(0.7) ? faker.date.recent() : null,
        updatedBy: faker.datatype.boolean(0.7) ? this.generateUUID() : null,
      },
    });
  }
}