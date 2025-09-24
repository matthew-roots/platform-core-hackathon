import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { CreateEnvironmentRequestDto } from "../dto/create-environment.dto";
import type { ListVariablesRequestDto } from "../dto/list-variables.dto";
import type { UpsertVariableRequestDto } from "../dto/upsert-variable.dto";
import type { GetVariableVersionRequestDto } from "../dto/get-variable-version.dto";
import { createEnvironment } from "../routes/environment.routes";
import {
  upsertVariable,
  listVariables,
  resolveVariables,
  getVariableVersion,
} from "../routes/variable.routes";
import { cleanupTestEnvironments } from "./azurite.utils";
import { VariableScope } from "../dto/variable-scope.dto";
import { mockAuthDataWithOverrides } from "!tests/utils/mock-auth-data-with-overrides";

// Organization ID is set in the beforeEach hook
let TEST_ORGANIZATION_ID = "";

describe("Secrets Service Integration Tests - Variable Routes", () => {
  beforeEach(async () => {
    // Clean up any existing test data before each test
    TEST_ORGANIZATION_ID = await cleanupTestEnvironments();

    // Set up authentication context for tests
    await mockAuthDataWithOverrides({
      organizationId: TEST_ORGANIZATION_ID,
      userID: TEST_ORGANIZATION_ID, // Using same ID for simplicity in tests
    });
  });

  afterEach(async () => {
    // Clean up test data after each test
    await cleanupTestEnvironments();
  });

  describe("Variable CRUD operations", () => {
    // Test all variable scopes
    const variableScopes: VariableScope[] = [
      "environment",
      "workspace",
      "project",
      "flow",
    ];

    describe.each(variableScopes)("for %s scope", (variableScope) => {
      it(`should upsert, list, resolve, and get a variable at the ${variableScope} scope`, async () => {
        const createRequest: CreateEnvironmentRequestDto = {
          name: `Test Environment Integration ${variableScope}`,
          description: `Created during integration test for ${variableScope} scope`,
        };

        const createResponse = await createEnvironment(createRequest);

        const upsertRequest: UpsertVariableRequestDto = {
          environmentId: createResponse.environmentId,
          scope: variableScope,
          key: "test",
          value: "Test Value",
          // Add required fields based on scope
          ...(variableScope === "workspace" && {
            workspaceId: "test-workspace-id",
          }),
          ...(variableScope === "project" && {
            workspaceId: "test-workspace-id",
            projectId: "test-project-id",
          }),
          ...(variableScope === "flow" && {
            workspaceId: "test-workspace-id",
            projectId: "test-project-id",
            flowId: "test-flow-id",
          }),
        };

        // UPSERT a variable and assert the response
        const upsertResponse = await upsertVariable(upsertRequest);

        expect(upsertResponse).toBeDefined();
        expect(upsertResponse.id).toBeDefined();
        expect(upsertResponse.key).toBe(upsertRequest.key);
        expect(upsertResponse.scope).toBe(variableScope);
        expect(upsertResponse.success).toBe(true);
        expect(upsertResponse.version).toBe(1);

        const listRequest: ListVariablesRequestDto = {
          environmentId: createResponse.environmentId,
          scope: variableScope,
          includeSecrets: true,
          page: 1,
          // Add required fields based on scope
          ...(variableScope === "workspace" && {
            workspaceId: "test-workspace-id",
          }),
          ...(variableScope === "project" && {
            workspaceId: "test-workspace-id",
            projectId: "test-project-id",
          }),
          ...(variableScope === "flow" && {
            workspaceId: "test-workspace-id",
            projectId: "test-project-id",
            flowId: "test-flow-id",
          }),
        };

        // LIST variables in the environment and assert the response
        const listVariablesResponse = await listVariables(listRequest);
        expect(listVariablesResponse).toBeDefined();
        expect(listVariablesResponse.data[0].id).toBeDefined();
        expect(listVariablesResponse.data[0].key).toBe(upsertRequest.key);
        expect(listVariablesResponse.data[0].scope).toBe(variableScope);
        expect(listVariablesResponse.data[0].success).toBe(true);
        expect(listVariablesResponse.data[0].version).toBe(1);
        expect(listVariablesResponse.data[0].createdBy).toBe(
          TEST_ORGANIZATION_ID,
        );
        expect(listVariablesResponse.data[0].updatedBy).toBe(
          TEST_ORGANIZATION_ID,
        );

        expect(listVariablesResponse.meta).toBeDefined();
        expect(listVariablesResponse.meta.total).toBe(1);
        expect(listVariablesResponse.meta.page).toBe(1);
        expect(listVariablesResponse.meta.perPage).toBe(10); // Default perPage value

        // RESOLVE variables in the environment and assert the response
        const resolveVariablesResponse = await resolveVariables({
          environmentId: createResponse.environmentId,
        });

        expect(resolveVariablesResponse).toBeDefined();
        expect(resolveVariablesResponse.environmentId).toBe(
          createResponse.environmentId,
        );
        expect(resolveVariablesResponse.resolved).toBeDefined();
        expect(resolveVariablesResponse.precedence).toBeDefined();

        expect(Array.isArray(resolveVariablesResponse.precedence)).toBe(true);
        expect(resolveVariablesResponse.precedence).toEqual([
          "flow",
          "project",
          "workspace",
          "environment",
        ]);

        const resolvedVariables = resolveVariablesResponse.resolved;
        expect(typeof resolvedVariables).toBe("object");

        // We should have exactly one resolved variable with the ID we created
        const variableIds = Object.keys(resolvedVariables);
        expect(variableIds.length).toBe(1);
        expect(variableIds).toContain(upsertResponse.id);

        const resolvedVariable = resolvedVariables[upsertResponse.id];
        console.log("Resolved Variable: ", resolvedVariable);
        expect(resolvedVariable).toBeDefined();
        expect(resolvedVariable.name).toBe("test"); // matches our upsert request
        expect(resolvedVariable.resolvedValue).toBe("Test Value"); // matches our upsert request
        expect(resolvedVariable.resolvedScope).toBe(variableScope); // matches our variable scope
        expect(resolvedVariable.isSecret).toBe(true);
        if (variableScope === "environment") {
          expect(resolvedVariable.resolvedScopeId).toBe(
            createResponse.environmentId,
          );
        } else {
          expect(resolvedVariable.resolvedScopeId).toBe(
            `test-${variableScope}-id`,
          );
        }
        expect(resolvedVariable.resolvedVersion).toBe(1); // first version

        const getVariableVersionRequest: GetVariableVersionRequestDto = {
          environmentId: createResponse.environmentId,
          varId: upsertResponse.id,
          version: 1,
        };

        // GET the variable version  and assert the response
        const getVariableVersionResponse = await getVariableVersion(
          getVariableVersionRequest,
        );

        expect(getVariableVersionResponse).toBeDefined();
        expect(getVariableVersionResponse.id).toBe(upsertResponse.id);
        expect(getVariableVersionResponse.key).toBe(upsertRequest.key);
        expect(getVariableVersionResponse.scope).toBe(variableScope);
        expect(getVariableVersionResponse.version).toBe(1);
        expect(getVariableVersionResponse.success).toBeTruthy();
        expect(getVariableVersionResponse.createdBy).toBe(TEST_ORGANIZATION_ID);
        expect(getVariableVersionResponse.updatedBy).toBe(TEST_ORGANIZATION_ID);
        expect(getVariableVersionResponse.value).toBe("Test Value");
      });
    });
  });
});
