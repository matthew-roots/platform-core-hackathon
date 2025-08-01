import { faker } from "@faker-js/faker";
import { PermissionModel } from "@/db/client/models";
import { BaseSeeder } from "./base-seeder";
import * as entities from "@roots-ai/platform-libraries/permissions/entities";

export class PermissionSeeder extends BaseSeeder {
  get name(): string {
    return "Permission";
  }

  async seedBaseData(): Promise<PermissionModel[]> {
    const permissions: PermissionModel[] = [];

    // Generate permissions from all entities
    for (const entity of Object.values(entities)) {
      for (const action of entity.actions) {
        // Check if permission already exists
        const exists = await this.recordExists(this.prisma.permission, {
          scope: entity.scope,
          action: action,
        });

        if (!exists) {
          const permission = await this.prisma.permission.create({
            data: {
              id: this.generateUUID(),
              scope: entity.scope,
              action: action,
              ...this.created(true),
            },
          });
          permissions.push(permission);
        } else {
          // Get existing permission for return
          const existing = await this.prisma.permission.findFirst({
            where: {
              scope: entity.scope,
              action: action,
            },
          });
          if (existing) {
            permissions.push(existing);
          }
        }
      }
    }

    return permissions;
  }

  // No test data for permissions - they are purely base data
  async seedTestData(): Promise<PermissionModel[]> {
    return [];
  }
}
