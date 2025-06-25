import { Entity } from "@/_shared/base-models";

export const apiKeyEntity: Entity = {
  scope: "apikey",
  actions: ["list", "create", "read", "delete"],
} as const;

export const identityProviderEntity: Entity = {
  scope: "identity-provider",
  actions: ["list", "create", "read", "update", "delete"],
} as const;

export const permissionEntity: Entity = {
  scope: "permission",
  actions: ["list", "create", "delete", "grant", "revoke"],
} as const;

export const projectEntity: Entity = {
  scope: "project",
  actions: ["list", "create", "read", "update", "delete", "add", "remove"],
} as const;

export const tenantEntity: Entity = {
  scope: "tenant",
  actions: ["list", "create", "read", "update", "delete"],
} as const;

export const roleEntity: Entity = {
  scope: "role",
  actions: ["list", "create", "read", "update", "delete", "grant", "revoke"],
} as const;

export const userEntity: Entity = {
  scope: "user",
  actions: ["list", "create", "read", "update", "delete"],
} as const;

export const userIdentityEntity: Entity = {
  scope: "user-identity",
  actions: ["list", "create", "read", "delete"],
} as const;

export const tokenEntity: Entity = {
  scope: "token",
  actions: ["authenticate", "refresh", "validate", "introspect"],
} as const;

export const workItemsEntity: Entity = {
  scope: "workitems",
  actions: ["view", "assign", "update", "requeue", "close", "save", "create", "delete", "list"],
} as const;
