import type { AuthData } from "@/services/identity/backend/models/models";
import { SubjectType } from "@/services/identity/backend/models/models";
import { TEST_UUIDS } from "!tests/utils/uuid-helpers";

export const authData: AuthData = {
  userID: TEST_UUIDS.USER_1,
  userType: SubjectType.User,
  tenantId: TEST_UUIDS.TENANT_1,
  projectIds: [TEST_UUIDS.PROJECT_1, TEST_UUIDS.PROJECT_2],
  permissions: [
    "tenant:read",
    "tenant:create",
    "tenant:list",
    "tenant:delete",
    "project:create",
  ],
};
