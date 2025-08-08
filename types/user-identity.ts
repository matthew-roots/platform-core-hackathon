import { BaseModel } from "./base-models";

export interface UserIdentity extends BaseModel {
  userId: string;
  emailId: string;
  identityProviderId: string;
  identityProviderUserId: string;
  deletedAt: Date | null;
  deletedBy: string | null;
}
