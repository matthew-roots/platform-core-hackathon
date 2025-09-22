import { BaseModel } from "./base-models";
import { UserIdentity } from "./user-identity";

export const UserStatuses = {
  INVITED: "INVITED",
  ACTIVE: "ACTIVE",
  DEACTIVATED: "DEACTIVATED",
} as const;
export type UserStatus = (typeof UserStatuses)[keyof typeof UserStatuses];

export interface User extends BaseModel {
  firstName: string | null;
  lastName: string | null;
  email: string;
  status: UserStatus;
  activatedAt?: Date | null;
  // emails?: UserEmail[];
  identities?: UserIdentity[];
  permissions?: UserOrganizationPermission[];
  roles?: UserOrganizationRole[];
  organizations?: UserOrganization[];
}

// export interface UserEmail extends BaseModel {
//   userId: string;
//   email: string;
// }

export interface UserOrganization {
  userId: string;
  organizationId: string;
  projectIds: string[];
  createdAt: Date;
  createdBy: string;
  updatedAt?: Date | null;
  updatedBy?: string | null;
  deletedAt?: Date | null;
  deletedBy?: string | null;
}

export interface UserOrganizationPermission {
  userId: string;
  organizationId: string;
  permissionId: string;
  createdAt: Date;
  createdBy: string;
}

export interface UserOrganizationRole {
  userId: string;
  organizationId: string;
  roleId: string;
  createdAt: Date;
  createdBy: string;
}
