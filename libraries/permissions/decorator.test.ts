import { describe, it, expect, beforeEach, vi } from "vitest";
import { Entity } from "@roots-ai/platform-types/base-models";

// Test entities for testing
const testEntity: Entity = {
  scope: "test-entity",
  actions: ["read", "write", "delete"],
  public: true,
} as const;

const anotherTestEntity: Entity = {
  scope: "another-test-entity",
  actions: ["create", "update", "list"],
  public: false,
} as const;

let ApiPermission: any;
let entityServiceMap: any;

describe("@ApiPermission decorator", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    vi.resetModules();

    const decoratorModule = await import(
      "@roots-ai/platform-libraries/permissions/decorator"
    );
    const mapModule = await import(
      "@roots-ai/platform-libraries/permissions/entity-service-map"
    );

    ApiPermission = decoratorModule.ApiPermission;
    entityServiceMap = mapModule.entityServiceMap;

    Object.keys(entityServiceMap).forEach((key) => {
      delete entityServiceMap[key];
    });
  });

  it("should successfully apply decorator with valid entity and action", () => {
    class TestService {
      @ApiPermission(testEntity, "read")
      readMethod() {
        return "read result";
      }
    }

    const service = new TestService();

    // Verify the method still works
    expect(service.readMethod()).toBe("read result");

    // Verify the permission was registered in the map
    expect(entityServiceMap["readMethod"]).toEqual([testEntity, "read"]);
  });

  it("should register multiple permissions for different methods", () => {
    class TestService {
      @ApiPermission(testEntity, "read")
      readMethod() {
        return "read result";
      }

      @ApiPermission(testEntity, "write")
      writeMethod() {
        return "write result";
      }

      @ApiPermission(anotherTestEntity, "create")
      createMethod() {
        return "create result";
      }
    }

    new TestService();

    expect(entityServiceMap["readMethod"]).toEqual([testEntity, "read"]);
    expect(entityServiceMap["writeMethod"]).toEqual([testEntity, "write"]);
    expect(entityServiceMap["createMethod"]).toEqual([
      anotherTestEntity,
      "create",
    ]);
  });

  it("should throw error for invalid action", () => {
    expect(() => {
      // We need to bypass TypeScript to test runtime behavior
      const invalidDecorator = (ApiPermission as any)(
        testEntity,
        "invalid-action",
      );

      class InvalidActionService {
        @invalidDecorator
        invalidMethod() {
          return "test";
        }
      }
      new InvalidActionService();
    }).toThrow("Invalid action: invalid-action for entity: test-entity");
  });

  it("should throw error when methods have duplicate names", () => {
    // First application should work
    class FirstService {
      @ApiPermission(testEntity, "read")
      duplicateMethod() {
        return "first";
      }
    }

    // Create instance to trigger decorator
    new FirstService();

    // Second application to same method name should fail
    expect(() => {
      class SecondService {
        @ApiPermission(testEntity, "write")
        duplicateMethod() {
          return "second";
        }
      }
      new SecondService();
    }).toThrow(/Permission already applied for duplicateMethod:/);
  });

  it("should handle symbol property keys", () => {
    const symbolKey = Symbol("testMethod");

    class SymbolService {
      @ApiPermission(testEntity, "read")
      [symbolKey]() {
        return "symbol method";
      }
    }

    const service = new SymbolService();

    expect(service[symbolKey]()).toBe("symbol method");
    expect(entityServiceMap[symbolKey]).toEqual([testEntity, "read"]);
  });

  it("should throw error when action is not provided", () => {
    expect(() => {
      class NoActionService {
        @ApiPermission(testEntity, undefined)
        noActionMethod() {
          return "test";
        }
      }
      new NoActionService();
    }).toThrow("Invalid action: undefined for entity: test-entity");
  });

  it("should throw error when action is not in entity's actions", () => {
    expect(() => {
      class InvalidActionService {
        @ApiPermission(testEntity, "invalid-action")
        invalidMethod() {
          return "test";
        }
      }
      new InvalidActionService();
    }).toThrow("Invalid action: invalid-action for entity: test-entity");
  });
});
