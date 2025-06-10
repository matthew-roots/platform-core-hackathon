// encore exec -- npx tsx ./seed.ts

import { faker } from "@faker-js/faker";
import { generateApiKeyData } from "@/Auth/api-key/service";
import { prisma as authPrisma } from "../Auth/database";
import {
  ApiKey,
  IdentityProvider,
  Permission,
  Role,
  RolePermissions,
  User,
  UserIdentity,
  UserTenantRole,
  UserTenantPermission,
} from "../Auth/db/client";
import { prisma as tenantPrisma } from "../Tenant/database";
import { Tenant, Project, ProjectUser } from "../Tenant/db/client";
import * as entities from "../_shared/entities";

faker.seed(88);

const DEFAULT_ID = "00000000-0000-0000-0000-000000000000";

let otherUsersExist = false;

const users: User[] = [];
for (let i = 0; i < 10; i++) {
  users.push(createUser());

  otherUsersExist = true;
}

const identityProviders = [
  {
    id: DEFAULT_ID,
    name: "Roots",
    domainHint: "rootsautomation.com",
    hostnames: ["rootsautomation.com", "roots.ai"],
    ...created(true),
    ...updated(0),
    ...deleted(0),
  },
  ...faker.helpers.multiple(createIdentityProvider, {
    count: 3,
  }),
];

const userIdentities: UserIdentity[] = [];
for (const user of users) {
  // Skip the default user for identities
  if (user.id === DEFAULT_ID) {
    continue;
  }

  const identityProvider = faker.helpers.arrayElement(identityProviders);
  userIdentities.push(createUserIdentity(user, identityProvider));
}

const permissions: Permission[] = [];
for (const entity of Object.values(entities)) {
  for (const action of entity.actions) {
    permissions.push(createPermission(entity.scope, action));
  }

  // // Add a few deleted permissions
  // for (let i = 0; i < 2; i++) {
  //   permissions.push(createPermission(entity.scope, faker.word.verb(5), 1));
  // }
}

const tenants = faker.helpers.multiple(createTenant, {
  count: 10,
});

const roleNames = ["ROOTS_INTERNAL_ADMIN", "ADMIN", "ANNOTATOR"];
const roles: Role[] = [];
for (const name of roleNames) {
  roles.push(createRole(name));
}
for (const tenant of tenants) {
  const name = faker.word.noun({ length: { min: 3, max: 5 } }).toUpperCase();
  faker.helpers.multiple(
    () => {
      roles.push(createRole(name, tenant));
    },
    {
      count: { min: 1, max: 3 },
    },
  );
}

const rolePermissions: RolePermissions[] = [];
for (const role of roles) {
  let permissionsForRole;
  if (role.name === "ROOTS_INTERNAL_ADMIN") {
    permissionsForRole = permissions;
  } else if (role.name === "ADMIN") {
    permissionsForRole = permissions.filter(
      (permission) =>
        permission.scope !== "tenant" && permission.action !== "delete",
    );
  } else {
    permissionsForRole = permissions.filter(
      (permission) =>
        permission.scope === "project" && permission.action !== "create",
    );
  }

  for (const permission of permissionsForRole) {
    rolePermissions.push(createRolePermissions(role, permission));
  }
}

const projects = tenants.flatMap((tenant) =>
  faker.helpers.multiple(() => createProject(tenant), {
    count: { min: 1, max: 5 },
  }),
);

const apiKeys: ApiKey[] = [];
for (let i = 0; i < 10; i++) {
  apiKeys.push(await createApiKey());
}

const projectUsers = [];
const userTenantPermissions: UserTenantPermission[] = [];
const userTenantRoles: UserTenantRole[] = [];
for (const user of users) {
  const tenant = faker.helpers.arrayElement(tenants);
  const tenantProjects = faker.helpers.arrayElements(
    projects.filter((project) => project.tenantId === tenant.id),
    {
      min: 1,
      max: 3,
    },
  );
  for (const project of tenantProjects) {
    projectUsers.push(createProjectUser(user, tenant, project));
  }

  const permissionsForUser = faker.helpers.arrayElements(permissions, {
    min: 1,
    max: 3,
  });
  for (const permission of permissionsForUser) {
    userTenantPermissions.push(
      createUserTenantPermission(user, tenant, permission),
    );
  }

  const role = faker.helpers.arrayElement(
    roles.filter((role) => role.tenantId === tenant.id || !role.tenantId),
  );
  userTenantRoles.push(createuserTenantRole(user, role, tenant.id));
}

/**
 * HELPER FUNCTIONS
 */
function userId() {
  return faker.helpers.arrayElement(users).id;
}

function created(byDefaultUser: boolean = false) {
  return {
    createdAt: faker.date.past(),
    createdBy: byDefaultUser || !otherUsersExist ? DEFAULT_ID : userId(),
  };
}

function updated(probability: number = 0.3) {
  const updated = otherUsersExist && faker.datatype.boolean(probability);

  return {
    updatedAt: updated ? faker.date.recent() : null,
    updatedBy: updated ? faker.helpers.arrayElement(users).id : null,
  };
}

function deleted(probability: number = 0.3) {
  const deleted = otherUsersExist && faker.datatype.boolean(probability);

  return {
    deletedAt: deleted ? faker.date.recent() : null,
    deletedBy: deleted ? faker.helpers.arrayElement(users).id : null,
  };
}

/**
 * Data Generators
 */
async function createApiKey(): Promise<ApiKey> {
  const { apiKey, apiKeyHash, apiKeyPrefix } = await generateApiKeyData();
  const tenantId = faker.helpers.arrayElement(tenants).id;

  const key = {
    id: faker.string.uuid(),
    tenantId,
    apiKeyPrefix,
    apiKeyHash,
    projectIds: faker.helpers.arrayElements(
      projects
        .filter((project) => project.tenantId === tenantId)
        .map((p) => p.id),
      {
        min: 1,
        max: 3,
      },
    ),
    permissions: faker.helpers
      .arrayElements(permissions, {
        min: 2,
        max: 3,
      })
      .map((p) => `${p.scope}:${p.action}`),
    ...created(),
    ...deleted(),
    expiresAt: faker.datatype.boolean()
      ? faker.date.future({ years: 1 })
      : null,
  };

  console.log(
    `Generated ${key.deletedAt ? "DELETED" : "ACTIVE"} API Key:`,
    apiKey,
    key.id,
    tenantId,
  );

  return key;
}

function createIdentityProvider(): IdentityProvider {
  return {
    id: faker.string.uuid(),
    name: faker.company.name(),
    domainHint: faker.internet.domainName(),
    hostnames: faker.helpers.multiple(() => faker.internet.domainName(), {
      count: { min: 1, max: 3 },
    }),
    ...created(),
    ...updated(),
    ...deleted(),
  };
}

function createPermission(scope: string, action: string): Permission {
  return {
    id: faker.string.uuid(),
    scope,
    action,
    ...created(true),
  };
}

function createProject(tenant: Tenant): Project {
  return {
    id: faker.string.uuid(),
    name: faker.company.name(),
    tenantId: tenant.id,
    ...created(),
    ...updated(),
    ...deleted(),
  };
}

function createRole(name: Role["name"], tenant?: Tenant): Role {
  return {
    id: faker.string.uuid(),
    tenantId: tenant ? tenant.id : null,
    name,
    ...created(!tenant),
    ...updated(),
    ...deleted(tenant ? 0.5 : 0),
  };
}

function createRolePermissions(
  role: Role,
  permission: Permission,
): RolePermissions {
  return {
    roleId: role.id,
    tenantId: role.tenantId,
    permissionId: permission.id,
    ...created(),
  };
}

function createTenant(): Tenant {
  const tenant = {
    id: faker.string.uuid(),
    name: faker.company.name(),
    decisionTreeCustomerId: faker.string.uuid(),
    ...created(),
    ...updated(),
    ...deleted(),
  };

  return tenant;
}

function createUser(): User {
  // Default user is always present and is deactivated
  const status = faker.helpers.arrayElement(
    otherUsersExist ? ["INVITED", "ACTIVE", "DEACTIVATED"] : ["DEACTIVATED"],
  );

  const firstName = faker.person.firstName();
  const lastName = faker.person.lastName();

  const user = {
    id: otherUsersExist ? faker.string.uuid() : DEFAULT_ID,
    firstName,
    lastName,
    email: otherUsersExist
      ? faker.internet.email({
          firstName,
          lastName,
        })
      : "-@roots.ai",
    status: status,
    createdAt: faker.date.past(),
    createdBy:
      otherUsersExist && faker.datatype.boolean(0.7)
        ? faker.helpers.arrayElement(users).id
        : DEFAULT_ID,
    ...updated(),
    activatedAt: status !== "INVITED" ? faker.date.recent() : null,
    ...deleted(!otherUsersExist || status === "DEACTIVATED" ? 1 : 0),
  };

  return user;
}

function createUserIdentity(
  user: User,
  identityProvider: IdentityProvider,
): UserIdentity {
  return {
    id: faker.string.uuid(),
    userId: user.id,
    identityProviderId: identityProvider.id,
    identityProviderUserId: faker.string.uuid(),
    createdAt: faker.date.past(),
    createdBy: user.id,
    ...deleted(0),
  };
}

function createProjectUser(
  user: User,
  tenant: Tenant,
  project: Project,
): ProjectUser {
  return {
    userId: user.id,
    tenantId: tenant.id,
    projectId: project.id,
    ...created(),
    ...updated(),
    ...deleted(),
  };
}

function createUserTenantPermission(
  user: User,
  tenant: Tenant,
  permission: Permission,
): UserTenantPermission {
  return {
    userId: user.id,
    tenantId: tenant.id,
    permissionId: permission.id,
    ...created(),
  };
}

function createuserTenantRole(
  user: User,
  role: Role,
  tenantId: string,
): UserTenantRole {
  return {
    userId: user.id,
    tenantId: tenantId,
    roleId: role.id,
    ...created(),
  };
}

/**
 * Seed the database
 */

try {
  await authPrisma.user.createMany({
    data: users,
  });
  console.log("Users seeded successfully");

  await authPrisma.identityProvider.createMany({
    data: identityProviders,
  });
  console.log("Identity providers seeded successfully");

  await authPrisma.userIdentity.createMany({
    data: userIdentities,
  });
  console.log("User identities seeded successfully");

  await authPrisma.permission.createMany({
    data: permissions,
  });
  console.log("Permissions seeded successfully");

  await authPrisma.role.createMany({
    data: roles,
  });
  console.log("Roles seeded successfully");

  await authPrisma.rolePermissions.createMany({
    data: rolePermissions,
  });
  console.log("Role permissions seeded successfully");

  await authPrisma.apiKey.createMany({
    data: apiKeys,
  });
  console.log("Api keys seeded successfully");

  await authPrisma.userTenantPermission.createMany({
    data: userTenantPermissions,
  });
  console.log("User permissions seeded successfully");

  await authPrisma.userTenantRole.createMany({
    data: userTenantRoles,
  });
  console.log("User roles seeded successfully");
} catch (error) {
  console.error("Error seeding:", error);
} finally {
  // Disconnect from the database
  await authPrisma.$disconnect();
}
try {
  await tenantPrisma.tenant.createMany({
    data: tenants,
  });
  console.log("Tenants seeded successfully");

  await tenantPrisma.project.createMany({
    data: projects,
  });
  console.log("Projects seeded successfully");

  await tenantPrisma.projectUser.createMany({
    data: projectUsers,
  });
  console.log("User projects seeded successfully");
} catch (error) {
  console.error("Error seeding:", error);
} finally {
  // Disconnect from the database
  await tenantPrisma.$disconnect();
}
