import { MinLen } from "encore.dev/validate";
import { FileCategory } from "@/db/client/enums";

export interface UploadFileDto {
    organizationId: string & MinLen<1>;
    workspaceId: string & MinLen<1>;
    category?: FileCategory;
    createdBy?: string;
}
