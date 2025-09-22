import type { AuthData } from "@roots-ai/platform-types/auth";
import { SubjectType } from "@roots-ai/platform-types/subject";
import { TEST_UUIDS } from "../utils/uuid-helpers";

export const authData: AuthData = {
  userID: TEST_UUIDS.USER_1,
  userType: SubjectType.User,
  organizationId: TEST_UUIDS.ORGANIZATION_1,
  projectIds: [TEST_UUIDS.PROJECT_1, TEST_UUIDS.PROJECT_2],
  permissions: [
    "organization:read",
    "organization:create",
    "organization:list",
    "organization:delete",
    "project:create",
  ],
};
