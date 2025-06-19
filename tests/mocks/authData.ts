import type { AuthData } from "@/Identity/models";
import { SubjectType } from "@/Identity/models";

export const authData: AuthData = {
  userID: "0b8c6f0e-4d3a-4b2e-9f1c-5a7d8e1f2c3d",
  userType: SubjectType.User,
  tenantId: "123e4567-e89b-12d3-a456-426614174000",
  projectIds: [
    "123e4567-e89b-12d3-a456-426614174001",
    "123e4567-e89b-12d3-a456-426614174002",
  ],
  permissions: ["tenant:read", "project:create"],
};
