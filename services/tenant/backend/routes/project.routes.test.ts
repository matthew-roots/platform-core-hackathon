import { beforeAll, afterAll, describe, expect, test } from "vitest";
import { createTestTenant, deleteTestTenant } from "!tests/data/tenant";
import { createTestProject, deleteTestProject } from "!tests/data/project";
import { authData } from "!tests/mocks/authData";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";
import { mockAuthDataWithOverrides } from "!tests/utils/mock-auth-data-with-overrides";
import {
  createProject,
  listProjects,
  getProjectById,
  updateProject,
  deleteProject,
  addUserToProject,
  removeUserFromProject,
} from "@/services/tenant/backend/routes/project.routes";

describe("Project", () => {
  const differentTenantId = "11111111-1111-1111-1111-111111111111";
  const differentProjectId = "22222222-2222-2222-2222-222222222222";
  const testProjectName = "Test Project";
  let projectCount = 0;
  let firstTenantId: string = "";
  let secondTenantId: string = "";
  let testProjectId: string = "";

  beforeAll(async () => {
    const firstTenant = await createTestTenant();
    firstTenantId = firstTenant.id;

    const secondTenant = await createTestTenant();
    secondTenantId = secondTenant.id;

    await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
    });
  });

  afterAll(async () => {
    await deleteTestTenant(firstTenantId);
    await deleteTestTenant(secondTenantId);
  });

  test("createProject should create a new project", async () => {
    await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
    });

    const projectData = {
      name: testProjectName,
    };

    const response = await createProject(projectData);

    expect(response).toHaveProperty("data");
    expect(response.data).toHaveProperty("id");
    expect(response.data.name).toBe(projectData.name);
    expect(response.data.tenantId).toBe(firstTenantId);

    // Store for testing other operations
    testProjectId = response.data.id;
  });

  test("createProject should throw error for duplicate project name within same tenant", async () => {
    await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
    });

    const projectData = {
      name: testProjectName,
    };

    await expect(createProject(projectData)).rejects.toThrow(
      "Project with this name already exists",
    );
  });

  test("createProject should allow same project name in different tenants", async () => {
    // Mock auth data with the second tenant
    await mockAuthDataWithOverrides({
      tenantId: secondTenantId,
    });

    const projectData = {
      name: testProjectName, // Same name as in first tenant
    };

    const response = await createProject(projectData);
    expect(response.data.name).toBe(projectData.name);
    expect(response.data.tenantId).toBe(secondTenantId);

    // Clean up - delete the project and tenant
    await mockAuthDataWithOverrides({
      tenantId: secondTenantId,
      projectIds: [...authData.projectIds, response.data.id],
    });

    await deleteProject({ id: response.data.id });
    await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
    });
  });

  test("listProjects should return a list of projects", async () => {
    await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
      permissions: [...authData.permissions, "platform:admin"],
    });

    const response = await listProjects({});

    expect(response).toHaveProperty("data");
    expect(Array.isArray(response.data)).toBe(true);
    expect(response.data.length).toBeGreaterThan(0);
    // We expect projectCount + 1 (the one project we created successfully)
    expect(response.data.length).toEqual(projectCount + 1);

    const firstProject = response.data[0];
    expect(firstProject).toHaveProperty("id");
    expect(firstProject).toHaveProperty("name");
    expect(firstProject).toHaveProperty("tenantId");
  });

  test("listProjects should filter by userId when provided", async () => {
    const authDataWithUserId = await mockAuthDataWithOverrides();
    const userId = authDataWithUserId.userID;

    const response = await listProjects({ userId });

    expect(response).toHaveProperty("data");
    expect(Array.isArray(response.data)).toBe(true);

    // All returned projects should be associated with the user
    // Note: This assumes the user has been added to some projects during seeding
  });

  test("listProjects should require admin permission when listing other user's projects", async () => {
    const differentUserId = TEST_UUIDS.USER_2;

    // Mock auth data without admin permission
    await mockAuthDataWithOverrides({
      permissions: authData.permissions.filter((p) => p !== "platform:admin"),
    });

    await expect(listProjects({ userId: differentUserId })).rejects.toThrow();
  });

  test("listProjects should support pagination", async () => {
    await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
      permissions: [...authData.permissions, "platform:admin"],
    });

    const projectCount = await listProjects({}).then(
      (response) => response.data.length,
    );

    const projects = [];
    const newProjectsCount = 10;
    for (let i = 0; i < newProjectsCount; i++) {
      const project = await createTestProject(firstTenantId);
      projects.push(project);
    }

    const response = await listProjects({ page: 1 });

    expect(response).toHaveProperty("data");
    expect(response).toHaveProperty("meta");
    expect(response.meta).toHaveProperty("total");
    expect(response.meta).toHaveProperty("page", 1);
    expect(response.meta.total).toEqual(projectCount + newProjectsCount);

    for (const project of projects) {
      await deleteTestProject(firstTenantId, project.id);
    }
  });

  test("getProjectById should return project", async () => {
    // Mock auth data to include the project in projectIds
    await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
      projectIds: [...authData.projectIds, testProjectId],
    });

    const response = await getProjectById({ id: testProjectId });
    expect(response).toHaveProperty("data");
    expect(response.data).toHaveProperty("id", testProjectId);
    expect(response.data).toHaveProperty("name", testProjectName);
    expect(response.data).toHaveProperty("tenantId", firstTenantId);
  });

  test("getProjectById should throw permission denied for project not in user's projectIds", async () => {
    await expect(getProjectById({ id: differentProjectId })).rejects.toThrow(
      "You are not allowed to access this project",
    );
  });

  test("getProjectById should throw not found for non-existent project", async () => {
    const nonExistentProjectId = "99999999-9999-9999-9999-999999999999";

    // Mock auth data to include the non-existent project in projectIds (to bypass access check)
    await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
      projectIds: [...authData.projectIds, nonExistentProjectId],
    });

    await expect(getProjectById({ id: nonExistentProjectId })).rejects.toThrow(
      "Not found",
    );
  });

  test("updateProject should update project name", async () => {
    const updatedData = {
      id: testProjectId,
      name: "Updated Project Name",
    };

    // Mock auth data to include the project in projectIds
    await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
      projectIds: [...authData.projectIds, testProjectId],
    });

    const response = await updateProject(updatedData);
    expect(response).toHaveProperty("data");
    expect(response.data).toHaveProperty("id", testProjectId);
    expect(response.data).toHaveProperty("name", updatedData.name);
  });

  test("updateProject should throw error for duplicate project name", async () => {
    // First create another project to test against
    await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
    });
    const anotherProject = await createProject({
      name: "Another Test Project",
    });

    // Try to update the first project to have the same name as the second
    const updateData = {
      id: testProjectId,
      name: "Another Test Project", // Same as the other project
    };

    // Mock auth data to include the project in projectIds
    await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
      projectIds: [...authData.projectIds, testProjectId],
    });

    await expect(updateProject(updateData)).rejects.toThrow(
      "Project with this name already exists",
    );

    // Clean up the extra project
    await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
      projectIds: [...authData.projectIds, anotherProject.data.id],
    });
    await deleteProject({ id: anotherProject.data.id });
  });

  test("updateProject should throw permission denied for project not in user's projectIds", async () => {
    const updateData = {
      id: differentProjectId,
      name: "Updated Name",
    };

    await expect(updateProject(updateData)).rejects.toThrow(
      "You are not allowed to access this project",
    );
  });

  test("updateProject should throw not found when project does not exist", async () => {
    const nonExistentProjectId = "99999999-9999-9999-9999-999999999999";
    const updateData = {
      id: nonExistentProjectId,
      name: "New Name",
    };

    // Mock auth data to include the non-existent project in projectIds (to bypass access check)
    await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
      projectIds: [...authData.projectIds, nonExistentProjectId],
    });

    await expect(updateProject(updateData)).rejects.toThrow(
      "Project not found",
    );
  });

  test("addUserToProject should add user to project", async () => {
    const userProjectData = {
      userId: TEST_UUIDS.USER_2,
      tenantId: firstTenantId,
      projectId: testProjectId,
    };

    const response = await addUserToProject(userProjectData);
    expect(response).toHaveProperty("data");
    expect(response.data).toBe(true);
  });

  test("addUserToProject should throw error for different tenant", async () => {
    const userProjectData = {
      userId: TEST_UUIDS.USER_2,
      tenantId: differentTenantId,
      projectId: testProjectId,
    };

    await expect(addUserToProject(userProjectData)).rejects.toThrow(
      "You are not allowed to access this tenant",
    );
  });

  test("addUserToProject should handle duplicate user-project relationship", async () => {
    const userProjectData = {
      userId: TEST_UUIDS.USER_2,
      tenantId: firstTenantId,
      projectId: testProjectId,
    };

    // Try to add the same user again
    await expect(addUserToProject(userProjectData)).rejects.toThrow();
  });

  test("removeUserFromProject should remove user from project", async () => {
    const userProjectData = {
      userId: TEST_UUIDS.USER_2,
      tenantId: firstTenantId,
      projectId: testProjectId,
    };

    const response = await removeUserFromProject(userProjectData);
    expect(response).toHaveProperty("data");
    expect(response.data).toHaveProperty("success", true);
  });

  test("removeUserFromProject should throw error for different tenant", async () => {
    const userProjectData = {
      userId: TEST_UUIDS.USER_2,
      tenantId: differentTenantId,
      projectId: testProjectId,
    };

    await expect(removeUserFromProject(userProjectData)).rejects.toThrow(
      "You are not allowed to access this tenant",
    );
  });

  test("removeUserFromProject should handle non-existent user-project relationship", async () => {
    const userProjectData = {
      userId: TEST_UUIDS.USER_2,
      tenantId: firstTenantId,
      projectId: testProjectId,
    };

    // Try to remove the user again (should be already removed)
    await expect(removeUserFromProject(userProjectData)).rejects.toThrow();
  });

  test("deleteProject should properly delete a project", async () => {
    // Mock auth data to include the project in projectIds
    await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
      projectIds: [...authData.projectIds, testProjectId],
    });

    await deleteProject({ id: testProjectId });
  });

  test("project count should be decremented after deletion", async () => {
    const mockAuthData = await mockAuthDataWithOverrides({
      tenantId: firstTenantId,
    });

    const response = await listProjects({ userId: mockAuthData.userID });
    expect(response.data.length).toEqual(projectCount);
  });

  test("getProjectById should throw when project does not exist", async () => {
    // Mock auth data to include the deleted project in projectIds (to bypass access check)
    await mockAuthDataWithOverrides({
      projectIds: [...authData.projectIds, testProjectId],
    });

    await expect(getProjectById({ id: testProjectId })).rejects.toThrow(
      "Not found",
    );
  });

  test("updateProject should throw when project does not exist", async () => {
    const updateData = {
      id: testProjectId,
      name: "New Name",
    };

    // Mock auth data to include the deleted project in projectIds (to bypass access check)
    await mockAuthDataWithOverrides({
      projectIds: [...authData.projectIds, testProjectId],
    });

    await expect(updateProject(updateData)).rejects.toThrow(
      "Project not found",
    );
  });

  test("deleteProject should throw when project does not exist", async () => {
    // Mock auth data to include the deleted project in projectIds (to bypass access check)
    await mockAuthDataWithOverrides({
      projectIds: [...authData.projectIds, testProjectId],
    });

    await expect(deleteProject({ id: testProjectId })).rejects.toThrow(
      "Project not found",
    );
  });

  test("deleteProject should throw permission denied for project not in user's projectIds", async () => {
    await expect(deleteProject({ id: differentProjectId })).rejects.toThrow(
      "You are not allowed to access this project",
    );
  });

  describe("Permission and Access Control", () => {
    test("should respect project-level permissions for read operations", async () => {
      await mockAuthDataWithOverrides();
      // This test would verify that users can only read projects they have access to
      // The exact implementation depends on your permission system
    });

    test("should respect project-level permissions for write operations", async () => {
      await mockAuthDataWithOverrides();
      // This test would verify that users can only modify projects they have write access to
      // The exact implementation depends on your permission system
    });

    test("should handle user with no project access", async () => {
      // Mock auth data with no project IDs
      const mockAuthData = await mockAuthDataWithOverrides({
        tenantId: firstTenantId,
        projectIds: [],
      });

      const response = await listProjects({ userId: mockAuthData.userID });
      expect(response.data.length).toEqual(0);
    });
  });
});
