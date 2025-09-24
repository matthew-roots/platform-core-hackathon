import { Entity } from "@roots-ai/platform-types/base-models";

export const apiKeyEntity: Entity = {
  scope: "apikey",
  actions: ["list", "create", "read", "delete"],
  public: true,
} as const;

export const configurationEntity: Entity = {
  scope: "configuration",
  actions: ["list", "create", "read", "update", "delete"],
  public: true,
} as const;

export const decisionTreeEntity: Entity = {
  scope: "decision-tree",
  actions: ["list", "create", "read", "update", "delete"],
  public: true,
} as const;

export const identityProviderEntity: Entity = {
  scope: "identity-provider",
  actions: ["list", "create", "read", "update", "delete"],
  public: true,
} as const;

export const permissionEntity: Entity = {
  scope: "permission",
  actions: ["list", "create", "delete", "grant", "revoke"],
  public: true,
} as const;

export const platformEntity: Entity = {
  scope: "platform",
  actions: ["admin"],
  public: false,
} as const;

export const projectEntity: Entity = {
  scope: "project",
  actions: ["list", "create", "read", "update", "delete", "add", "remove"],
  public: true,
} as const;

export const organizationEntity: Entity = {
  scope: "organization",
  actions: ["list", "create", "read", "update", "delete"],
  public: true,
} as const;

export const roleEntity: Entity = {
  scope: "role",
  actions: ["list", "create", "read", "update", "delete", "grant", "revoke"],
  public: true,
} as const;

export const scheduleEntity: Entity = {
  scope: "schedule",
  actions: ["list", "create", "read", "update", "delete"],
  public: true,
} as const;

export const triggerEntity: Entity = {
  scope: "trigger",
  actions: ["list", "create", "read", "update", "delete"],
  public: true,
} as const;

export const userEntity: Entity = {
  scope: "user",
  actions: ["list", "create", "read", "update", "delete"],
  public: true,
} as const;

export const userIdentityEntity: Entity = {
  scope: "user-identity",
  actions: ["list", "create", "read", "delete"],
  public: true,
} as const;

export const tokenEntity: Entity = {
  scope: "token",
  actions: ["authenticate", "refresh", "validate", "introspect"],
  public: true,
} as const;

export const workItemsEntity: Entity = {
  scope: "workitems",
  actions: [
    "view",
    "assign",
    "update",
    "requeue",
    "close",
    "save",
    "create",
    "delete",
    "list",
  ],
  public: true,
} as const;

export const environmentEntity: Entity = {
  scope: "environment",
  actions: ["list", "create", "read", "update", "delete"],
  public: true,
} as const;

export const variableEntity: Entity = {
  scope: "variable",
  actions: ["upsert", "list", "resolve"],
  public: true,
} as const;
