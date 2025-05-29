// encore exec -- npx tsx ./seed.ts

import { faker } from "@faker-js/faker";
import { generateApiKeyData } from "@/Auth/api-key/service";
import { prisma as authPrisma } from "../Auth/database";
import {
  ApiKey,
  ApiKeyPermission,
  ApiKeyProjects,
  ApiKeyRoles,
  IdentityProvider,
  IdentityProviderHostname,
  Permission,
  Role,
  RolePermissions,
  User,
  UserEmail,
  UserIdentity,
  UserPermission,
  UserProject,
  UserRole,
} from "../Auth/db/client";
import { prisma as tenantPrisma } from "../Tenant/database";
import { Tenant, Project } from "../Tenant/db/client";
import * as entities from "../_shared/entities";

faker.seed(88);

// Generate unique emails
const emails = faker.helpers.uniqueArray(faker.internet.email, 1000);

let otherUsersExist = false;

const users: User[] = [];
for (let i = 0; i < 10; i++) {
  users.push(createUser());

  otherUsersExist = true;
}

const userEmails = users.flatMap((user) =>
  faker.helpers.multiple(() => createUserEmail(user), {
    count: { min: 1, max: 2 },
  }),
);

const identityProviders = faker.helpers.multiple(createIdentityProvider, {
  count: 3,
});

const identityProviderHostnames = identityProviders.flatMap(
  (identityProvider) => {
    return faker.helpers.multiple(
      () => createIdentityProviderHostname(identityProvider),
      {
        count: { min: 1, max: 3 },
      },
    );
  },
);

const userIdentities: UserIdentity[] = [];
for (const user of users) {
  const identityProvider = faker.helpers.arrayElement(identityProviders);
  const emailId = faker.helpers.arrayElement(
    userEmails.filter((email) => email.userId === user.id),
  ).id;
  userIdentities.push(createUserIdentity(user, identityProvider, emailId));
}

const permissions: Permission[] = [];
for (const entity of Object.values(entities)) {
  for (const action of entity.actions) {
    permissions.push(createPermission(entity.scope, action));
  }

  // Add a few deleted permissions
  for (let i = 0; i < 2; i++) {
    permissions.push(createPermission(entity.scope, faker.word.verb(5), 1));
  }
}

const tenants = faker.helpers.multiple(createTenant, {
  count: 10,
});

const roleNames = ["ROOTS_INTERNAL_ADMIN", "ADMIN", "ANNOTATOR"];
const roles: Role[] = [];
for (const tenant of tenants) {
  for (const name of roleNames) {
    roles.push(createRole(name, tenant));
  }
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

const apiKeyPermissions: ApiKeyPermission[] = [];
const apiKeyProjects: ApiKeyProjects[] = [];
const apiKeyRoles: ApiKeyRoles[] = [];
for (const apiKey of apiKeys) {
  const permissionsForApiKey = faker.helpers.arrayElements(permissions, {
    min: 1,
    max: 3,
  });
  for (const permission of permissionsForApiKey) {
    apiKeyPermissions.push(createApiKeyPermission(apiKey, permission));
  }

  const projectsForApiKey = faker.helpers.arrayElements(
    projects.filter((project) => project.tenantId === apiKey.tenantId),
    {
      min: 1,
      max: 3,
    },
  );
  for (const project of projectsForApiKey) {
    apiKeyProjects.push(createApiKeyProject(apiKey, project));
  }

  const role = faker.helpers.arrayElement(
    roles.filter((role) => role.tenantId === apiKey.tenantId),
  );
  apiKeyRoles.push(createApiKeyRole(apiKey, role));
}

const userPermissions: UserPermission[] = [];
const userProjects: UserProject[] = [];
const userRoles: UserRole[] = [];
for (const user of users) {
  const tenant = faker.helpers.arrayElement(tenants);
  const permissionsForUser = faker.helpers.arrayElements(permissions, {
    min: 1,
    max: 3,
  });
  for (const permission of permissionsForUser) {
    userPermissions.push(createUserPermission(user, tenant, permission));
  }

  const projectsForUser = faker.helpers.arrayElements(
    projects.filter((project) => (project.tenantId = tenant.id)),
    {
      min: 1,
      max: 3,
    },
  );
  for (const project of projectsForUser) {
    userProjects.push(createUserProject(user, project));
  }

  const role = faker.helpers.arrayElement(
    roles.filter((role) => role.tenantId === tenant.id),
  );
  userRoles.push(createUserRole(user, role));
}

/**
 * HELPER FUNCTIONS
 */
function userId() {
  return faker.helpers.arrayElement(users).id;
}

function created() {
  return {
    createdAt: faker.date.past(),
    createdBy: otherUsersExist
      ? userId()
      : "00000000-0000-0000-0000-000000000000",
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
    ...created(),
    ...deleted(),
    expiresAt: faker.datatype.boolean()
      ? faker.date.future({ years: 1 })
      : null,
  };

  console.log(
    `Generated ${key.deletedAt ? "DELETED" : "ACTIVE"} API Key:`,
    apiKey,
    tenantId,
  );

  return key;
}

function createApiKeyPermission(
  apiKey: ApiKey,
  permission: Permission,
): ApiKeyPermission {
  return {
    apiKeyId: apiKey.id,
    permissionId: permission.id,
    tenantId: apiKey.tenantId,
    ...created(),
  };
}

function createApiKeyProject(apiKey: ApiKey, project: Project): ApiKeyProjects {
  return {
    apiKeyId: apiKey.id,
    tenantId: apiKey.tenantId,
    projectId: project.id,
    ...created(),
  };
}

function createApiKeyRole(apiKey: ApiKey, role: Role): ApiKeyRoles {
  return {
    apiKeyId: apiKey.id,
    tenantId: apiKey.tenantId,
    roleId: role.id,
    ...created(),
  };
}

function createIdentityProvider(): IdentityProvider {
  return {
    id: faker.string.uuid(),
    name: faker.company.name(),
    domainHint: faker.internet.domainName(),
    ...created(),
    ...updated(),
    ...deleted(),
  };
}

function createIdentityProviderHostname(
  identityProvider: IdentityProvider,
): IdentityProviderHostname {
  return {
    id: faker.string.uuid(),
    identityProviderId: identityProvider.id,
    hostname: faker.internet.domainName(),
    ...created(),
    ...updated(),
  };
}

function createPermission(
  scope: string,
  action: string,
  probability = 0,
): Permission {
  return {
    id: faker.string.uuid(),
    scope,
    action,
    ...created(),
    ...updated(probability),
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

function createRole(name: Role["name"], tenant: Tenant): Role {
  return {
    id: faker.string.uuid(),
    tenantId: tenant.id,
    name,
    ...created(),
    ...updated(),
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
    ...updated(),
  };
}

function createTenant(): Tenant {
  const tenant = {
    id: faker.string.uuid(),
    name: faker.company.name(),
    decisionTreeId: null,
    ...created(),
    ...updated(),
    ...deleted(),
  };

  return tenant;
}

function createUser(): User {
  const status = faker.helpers.arrayElement(
    otherUsersExist
      ? ["INVITED", "ACTIVE", "DEACTIVATED"]
      : ["INVITED", "ACTIVE"],
  );

  const user = {
    id: faker.string.uuid(),
    firstName: faker.person.firstName(),
    lastName: faker.person.lastName(),
    status: status,
    createdAt: faker.date.past(),
    createdBy:
      otherUsersExist && faker.datatype.boolean(0.7)
        ? faker.helpers.arrayElement(users).id
        : "00000000-0000-0000-0000-000000000000",
    ...updated(),
    activatedAt: status !== "INVITED" ? faker.date.recent() : null,
    ...deleted(status === "DEACTIVATED" ? 1 : 0),
  };

  return user;
}

function createUserEmail(user: User): UserEmail {
  return {
    id: faker.string.uuid(),
    userId: user.id,
    email: emails.pop()!,
    ...created(),
    ...updated(0),
    ...deleted(0),
  };
}

function createUserIdentity(
  user: User,
  identityProvider: IdentityProvider,
  emailId: string,
): UserIdentity {
  return {
    userId: user.id,
    emailId: emailId,
    identityProviderId: identityProvider.id,
    identityProviderUserId: faker.string.uuid(),
    createdAt: faker.date.past(),
  };
}

function createUserPermission(
  user: User,
  tenant: Tenant,
  permission: Permission,
): UserPermission {
  return {
    userId: user.id,
    tenantId: tenant.id,
    permissionId: permission.id,
    ...created(),
  };
}

function createUserProject(user: User, project: Project): UserProject {
  return {
    userId: user.id,
    tenantId: project.tenantId,
    projectId: project.id,
    ...created(),
  };
}

function createUserRole(user: User, role: Role): UserRole {
  return {
    userId: user.id,
    tenantId: role.tenantId,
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

  await authPrisma.userEmail.createMany({
    data: userEmails,
  });
  console.log("User emails seeded successfully");

  await authPrisma.identityProvider.createMany({
    data: identityProviders,
  });
  console.log("Identity providers seeded successfully");

  await authPrisma.identityProviderHostname.createMany({
    data: identityProviderHostnames,
  });
  console.log("Identity provider hostnames seeded successfully");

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

  await authPrisma.apiKeyPermission.createMany({
    data: apiKeyPermissions,
  });
  console.log("Api key permissions seeded successfully");

  await authPrisma.apiKeyProjects.createMany({
    data: apiKeyProjects,
  });
  console.log("Api key projects seeded successfully");

  await authPrisma.apiKeyRoles.createMany({
    data: apiKeyRoles,
  });
  console.log("Api key roles seeded successfully");

  await authPrisma.userPermission.createMany({
    data: userPermissions,
  });
  console.log("User permissions seeded successfully");

  await authPrisma.userProject.createMany({
    data: userProjects,
  });
  console.log("User projects seeded successfully");

  await authPrisma.userRole.createMany({
    data: userRoles,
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
} catch (error) {
  console.error("Error seeding:", error);
} finally {
  // Disconnect from the database
  await tenantPrisma.$disconnect();
}
